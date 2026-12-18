module.exports = function install(app, m, staff) {

  const crypto = require('crypto');

  const schema = new m.Schema({

    at: {
      type: Date,
      default: Date.now,
      expires: 2592000
    },

    ref: {
      type: String,
      index: true
    },

    code: String,
    reason: String,
    route: String,
    method: String,
    status: Number,
    ms: Number,
    device: String,
    browser: String,
    mode: String,
    page: String,
    role: String,

    done: {
      type: Boolean,
      default: false
    }
  });

  const Log = m.model(
    'DiagnosticEvent',
    schema
  );

  const base = '/api/diagnostic';

  // Limite pour éviter trop de logs

  let quota = 300;
  let client = 60;

  setInterval(() => {
    quota = 300;
    client = 60;
  }, 60000).unref();

  // =========================================
  // ENREGISTREMENT MONGODB
  // =========================================

  function save(req, fields) {

    if (
      quota <= 0 ||
      m.connection.readyState !== 1
    ) return;

    quota--;

    const ua = req.get('user-agent') || '';

    let page = 'autre';

    try {

      const p = new URL(
        req.get('referer')
      ).pathname;

      if ([
        '/',
        '/admin',
        '/login',
        '/professeur',
        '/etudiant',
        '/manager',
        '/parent/dashboard'
      ].includes(p)) {
        page = p;
      }

    } catch {}

    Log.create({

      ...fields,

      page,

      device:
        /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Android/.test(ua)
            ? 'Android'
            : 'Autre',

      browser:
        /Edg/.test(ua)
          ? 'Edge'
          : /CriOS|Chrome/.test(ua)
            ? 'Chrome'
            : /Firefox|FxiOS/.test(ua)
              ? 'Firefox'
              : /Safari/.test(ua)
                ? 'Safari'
                : 'Autre',

      mode:
        req.get('X-App-Mode') === 'pwa'
          ? 'PWA'
          : 'Web'

    }).catch(() => {
      console.warn('DIAG_WRITE_FAILED');
    });
  }

  const id = () =>
    crypto.randomBytes(8).toString('hex');

  // =========================================
  // SURVEILLANCE DES ROUTES API
  // =========================================

  app.use((req, res, next) => {

    if (
      !req.path.startsWith('/api/') ||
      req.path.startsWith(base)
    ) {
      return next();
    }

    const ref = id();
    const t = Date.now();

    res.set('X-Request-Id', ref);

    const json = res.json;

    res.json = function (body) {

      if (body?.code === 'SESSION_EXPIRED') {
        res.locals.expired = true;
      }

      return json.call(this, body);
    };

    res.once('finish', () => {

      const status = res.statusCode;

      if (status < 400) return;

      const route =
        req.route?.path || 'non reconnu';

      const code =
        res.locals.diag === 'DB-001'
          ? 'DB-001'
          : res.locals.diag === 'FILE-001' &&
            status !== 413
            ? 'FILE-001'
            : res.locals.expired
              ? 'AUTH-004'
              : status === 401
                ? (
                    route === '/api/login'
                      ? 'AUTH-001'
                      : 'AUTH-003'
                  )
                : status === 403
                  ? (
                      res.locals.inactive
                        ? 'AUTH-002'
                        : 'AUTH-005'
                    )
                  : status === 413
                    ? 'FILE-002'
                    : status >= 500
                      ? 'SRV-001'
                      : 'HTTP-' + status;

      save(req, {

        ref,
        code,
        status,
        route,

        reason: res.locals.diag || '',

        role:
          req.userRole ||
          (
            req.professeurId
              ? 'prof'
              : req.etudiantId
                ? 'etudiant'
                : req.adminId
                  ? 'admin'
                  : req.parentId
                    ? 'parent'
                    : '-'
          ),

        method: req.method,

        ms: Date.now() - t
      });
    });

    next();
  });

  // =========================================
  // ERREURS FRONTEND
  // =========================================

  app.post(
    base + '/client',

    require('express').json({
      limit: '1kb'
    }),

    (req, res) => {

      const code = req.body?.code;

      if (![
        'UI-001',
        'UI-002',
        'NET-001',
        'NET-002',
        'NET-003',
        'PWA-001'
      ].includes(code)) {

        return res.sendStatus(400);
      }

      if (client-- <= 0) {
        return res.sendStatus(429);
      }

      const ref = id();

      save(req, {
        ref,
        code,
        route: 'Client',
        reason: 'Signal navigateur'
      });

      res.json({ ref });
    }
  );

  // =========================================
  // PROTECTION ADMIN
  // =========================================

  app.use(

    base,

    (req, res, next) => {

      res.set('Cache-Control', 'no-store');

      const key = process.env.DIAG_KEY || '';

      const hash = s =>
        crypto.createHash('sha256')
          .update(s)
          .digest();

      if (
        key.length < 32 ||
        !crypto.timingSafeEqual(
          hash(key),
          hash(req.get('X-Diag-Key') || '')
        )
      ) {
        return res.sendStatus(403);
      }

      next();
    },

    staff,

    (req, res, next) => {

      if (
        req.userRole !== 'admin' ||
        req.user?.role !== 'global' ||
        !req.user.actif
      ) {
        return res.sendStatus(403);
      }

      next();
    }
  );

  // =========================================
  // LISTE ET RECHERCHE DES ERREURS
  // =========================================

  app.get(base, async (req, res) => {

    const q = {};

    const text = String(
      req.query.q || ''
    ).trim();

    if (text) {

      if (!/^[a-z0-9_:/ -]{1,64}$/i.test(text)) {
        return res.sendStatus(400);
      }

      q.$or = [
        'ref',
        'code',
        'route',
        'reason',
        'device',
        'browser',
        'role',
        'page'
      ].map(k => ({
        [k]: new RegExp(text, 'i')
      }));
    }

    if (['0', '1'].includes(req.query.done)) {
      q.done = req.query.done === '1';
    }

    const offset = Math.max(
      0,
      Math.min(
        50000,
        parseInt(req.query.skip, 10) || 0
      )
    );

    const rows = await Log.find(q)
      .sort({ at: -1 })
      .skip(offset)
      .limit(30)
      .lean();

    const total = await Log.countDocuments(q);

    const top = await Log.aggregate([

      {
        $match: q
      },

      {
        $group: {
          _id: '$code',
          n: { $sum: 1 }
        }
      },

      {
        $sort: { n: -1 }
      },

      {
        $limit: 6
      }
    ]);

    res.json({
      rows,
      total,
      top
    });
  });

  // =========================================
  // MARQUER UNE ERREUR COMME RESOLUE
  // =========================================

  app.patch(

    base + '/:ref',

    require('express').json({
      limit: '1kb'
    }),

    async (req, res) => {

      if (
        !/^[a-f0-9]{16}$/.test(req.params.ref) ||
        typeof req.body?.done !== 'boolean'
      ) {
        return res.sendStatus(400);
      }

      const r = await Log.updateOne(

        {
          ref: req.params.ref
        },

        {
          $set: {
            done: req.body.done
          }
        }
      );

      res.sendStatus(
        r.matchedCount ? 204 : 404
      );
    }
  );
}