const fs = require('fs');
const path = require('path');

const backup = 'backup-diagnostic.json';

const read = f => fs.readFileSync(f, 'utf8');

const write = (f, s) => fs.writeFileSync(f, s);

// =========================================
// ROLLBACK
// =========================================

if (process.argv[2] === 'rollback') {

  const old = JSON.parse(read(backup));

  const archive = 'diag-restore-' + Date.now();

  fs.mkdirSync(archive);

  for (const f of [
    ...Object.keys(old),
    'backend/diagnostic.js',
    'frontend/src/Diagnostics.js',
    backup
  ]) {
    fs.copyFileSync(
      f,
      archive + '/' + path.basename(f)
    );
  }

  for (const [f, s] of Object.entries(old)) {
    write(f, s);
  }

  for (const f of [
    'backend/diagnostic.js',
    'frontend/src/Diagnostics.js',
    backup
  ]) {
    fs.renameSync(
      f,
      archive + '/old-' + path.basename(f)
    );
  }

  console.log('Restored', archive);

  process.exit();
}

// =========================================
// BACKEND
// =========================================

function install(app, m, staff) {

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

// =========================================
// FRONTEND - SURVEILLANCE GLOBALE
// =========================================

function monitor() {

  const send = window.fetch.bind(window);

  const mode = () =>
    navigator.standalone ||
    window.matchMedia?.(
      '(display-mode: standalone)'
    ).matches
      ? 'pwa'
      : 'web';

  let last = 0;
  let timer;
  let pending = false;

  // Affichage du message utilisateur

  function show(text) {

    let box = document.getElementById(
      'diag-alert'
    );

    if (!box) {

      box = document.createElement('div');

      box.id = 'diag-alert';

      box.setAttribute('role', 'alert');

      box.style.cssText =
        'position:fixed;' +
        'bottom:24px;' +
        'left:5%;' +
        'max-width:88%;' +
        'padding:14px;' +
        'background:#802039;' +
        'color:white;' +
        'border-radius:12px;' +
        'z-index:2147483647;' +
        'overflow-wrap:anywhere;';

      document.body.append(box);
    }

    box.textContent = text;

    box.onclick = () => box.remove();

    clearTimeout(timer);

    timer = setTimeout(
      () => box.remove(),
      12000
    );
  }

  // Envoi d'une erreur frontend

  function report(code) {

    if (Date.now() - last < 2500) return;

    last = Date.now();

    const msg =
      code.startsWith('NET')
        ? 'Connexion interrompue. Réessayez.'
        : code === 'PWA-001'
          ? 'Stockage indisponible.'
          : 'Erreur dans la page.';

    show(msg + ' ' + code);

    if (!navigator.onLine) {
      pending = true;
      return;
    }

    send('/api/diagnostic/client', {

      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
        'X-App-Mode': mode()
      },

      body: JSON.stringify({ code })

    })
      .then(r => r.ok ? r.json() : null)
      .then(d => {

        if (d?.ref) {
          show(
            msg + ' ' + code +
            ' · ' + d.ref
          );
        }

      })
      .catch(() => {});
  }

  window.addEventListener('online', () => {

    if (pending) {
      pending = false;
      last = 0;
      report('NET-001');
    }
  });

  window.addEventListener('error', e => {

    report(
      e.error?.name === 'SecurityError'
        ? 'PWA-001'
        : 'UI-001'
    );
  });

  window.addEventListener(
    'unhandledrejection',
    e => {

      if (e.reason?.name !== 'AbortError') {
        report('UI-002');
      }
    }
  );

  function api(input) {

    try {

      const u = new URL(
        input?.url || input,
        window.location.href
      );

      return (
        u.origin === window.location.origin &&
        u.pathname.startsWith('/api/') &&
        !u.pathname.startsWith(
          '/api/diagnostic'
        )
      );

    } catch {
      return false;
    }
  }

  // =========================================
  // MESSAGES HTTP
  // =========================================

  function alertHttp(status, ref) {

    const message = {

      400: 'Vérifiez les champs',

      401:
        'Vérifiez vos identifiants ou reconnectez-vous',

      403:
        'Accès refusé ou session expirée',

      404:
        'Ressource introuvable',

      413:
        'Fichier trop volumineux',

      429:
        'Réessayez plus tard',

      503:
        'Service temporairement indisponible'
    };

    if (status >= 400) {

      show(
        (message[status] || 'Échec de la requête') +
        ' (HTTP ' + status + ')' +
        (
          ref
            ? ' · Référence ' + ref
            : ''
        )
      );
    }
  }

  // =========================================
  // INTERCEPTION FETCH
  // =========================================

  window.fetch = async (input, init) => {

    if (!api(input)) {
      return send(input, init);
    }

    const headers = new Headers(
      init?.headers || input?.headers
    );

    headers.set('X-App-Mode', mode());

    try {

      const r = await send(input, {
        ...init,
        headers
      });

      alertHttp(
        r.status,
        r.headers.get('X-Request-Id')
      );

      return r;

    } catch (e) {

      if (e.name !== 'AbortError') {

        report(
          navigator.onLine
            ? 'NET-002'
            : 'NET-001'
        );
      }

      throw e;
    }
  };

  // =========================================
  // INTERCEPTION AXIOS / XHR
  // =========================================

  const proto = XMLHttpRequest.prototype;
  const open = proto.open;

  proto.open = function (
    method,
    url,
    ...args
  ) {

    const out = open.call(
      this,
      method,
      url,
      ...args
    );

    if (api(url)) {

      this.setRequestHeader(
        'X-App-Mode',
        mode()
      );

      this.addEventListener(

        'load',

        () => alertHttp(
          this.status,
          this.getResponseHeader('X-Request-Id')
        ),

        { once: true }
      );

      this.addEventListener(

        'error',

        () => report(
          navigator.onLine
            ? 'NET-002'
            : 'NET-001'
        ),

        { once: true }
      );

      this.addEventListener(

        'timeout',

        () => report('NET-003'),

        { once: true }
      );
    }

    return out;
  };

  return report;
}

// =========================================
// PAGE ADMIN REACT
// =========================================

const ui = `

import React, { useState } from 'react';

const report = (${monitor.toString()})();

export class Boundary extends React.Component {

  state = {
    failed: false
  };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    report('UI-001');
  }

  render() {

    return this.state.failed ? (

      <main style={{padding:32}}>
        <h2>Erreur d'affichage</h2>

        <button
          onClick={() => window.location.reload()}
        >
          Recharger
        </button>

      </main>

    ) : this.props.children;
  }
}

export default function Diagnostics() {

  const [data, set] = useState(null);
  const [err, error] = useState('');
  const [skip, page] = useState(0);

  const key = React.useRef();
  const q = React.useRef();
  const done = React.useRef();

  async function load(n, row) {

    error('');

    const headers = {

      Authorization:
        'Bearer ' + localStorage.getItem('token'),

      'X-Diag-Key': key.current.value,

      'Content-Type': 'application/json'
    };

    try {

      const base = '/api/diagnostic';

      if (row) {

        const r = await fetch(
          base + '/' + row.ref,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              done: !row.done
            })
          }
        );

        if (!r.ok) {
          throw Error(
            'Modification refusée ' + r.status
          );
        }
      }

      const r = await fetch(

        base + '?' + new URLSearchParams({

          q: q.current.value,
          done: done.current.value,
          skip: n

        }),

        {
          headers,
          cache: 'no-store'
        }
      );

      if (!r.ok) {
        throw Error(
          'Accès ou filtre refusé ' + r.status
        );
      }

      set(await r.json());

      page(n);

    } catch (e) {

      set(null);
      error(e.message);
    }
  }

  const inputStyle = {
    padding: 12,
    borderRadius: 8,
    border: '1px solid #d1d5db',
    margin: 5,
    maxWidth: '100%'
  };

  const buttonStyle = {
    padding: '12px 18px',
    borderRadius: 8,
    border: 'none',
    background: '#2563eb',
    color: 'white',
    cursor: 'pointer',
    margin: 5
  };

  return (

    <main style={{
      padding: 24,
      background: '#f5f7fc',
      minHeight: '100vh',
      color: '#14223d'
    }}>

      <a href="/admin">
        ← Administration
      </a>

      <h1>Centre de diagnostic</h1>

      <p>
        Suivi des erreurs et incidents de l'application
      </p>

      <form
        onSubmit={e => {
          e.preventDefault();
          load(0);
        }}
      >

        <input
          type="password"
          ref={key}
          placeholder="Clé de diagnostic"
          required
          autoComplete="off"
          style={inputStyle}
        />

        <input
          ref={q}
          placeholder="Référence, API, code, iOS…"
          maxLength={64}
          style={inputStyle}
        />

        <select
          ref={done}
          style={inputStyle}
        >

          <option value="">Tous</option>
          <option value="0">À traiter</option>
          <option value="1">Résolus</option>

        </select>

        <button style={buttonStyle}>
          Rechercher
        </button>

      </form>

      <p role="alert" style={{color:'#dc2626'}}>
        {err}
      </p>

      {data && (

        <>

          <h2>{data.total} événements</h2>

          <div style={{
            display:'flex',
            flexWrap:'wrap',
            gap:12,
            marginBottom:20
          }}>

            {data.top.map(t => (

              <div
                key={t._id}
                style={{
                  background:'white',
                  padding:18,
                  borderRadius:12,
                  borderLeft:'4px solid #2563eb'
                }}
              >
                <strong>{t._id}</strong>
                <div style={{fontSize:24}}>
                  {t.n}
                </div>
              </div>

            ))}

          </div>

          <div style={{
            overflowX:'auto',
            background:'white',
            borderRadius:12
          }}>

            <table style={{
              width:'100%',
              borderSpacing:12,
              textAlign:'left'
            }}>

              <thead>
                <tr>

                  {[
                    'Date',
                    'Référence',
                    'Erreur',
                    'Page / API',
                    'Rôle',
                    'Appareil',
                    'Durée',
                    'État'
                  ].map(h => (

                    <th key={h}>
                      {h}
                    </th>

                  ))}

                </tr>
              </thead>

              <tbody>

                {data.rows.map(r => (

                  <tr key={r.ref}>

                    <td>
                      {new Date(r.at)
                        .toLocaleString('fr-FR')}
                    </td>

                    <td>
                      <code>{r.ref}</code>
                    </td>

                    <td>
                      <strong style={{
                        color:'#dc2626'
                      }}>
                        {r.code}
                      </strong>

                      <div>{r.status}</div>
                      <div>{r.reason}</div>
                    </td>

                    <td>
                      <div>{r.page}</div>
                      <div>{r.method} {r.route}</div>
                    </td>

                    <td>{r.role}</td>

                    <td>
                      {r.device}
                      <br/>
                      {r.browser} {r.mode}
                    </td>

                    <td>
                      {r.ms != null
                        ? r.ms + ' ms'
                        : '—'}
                    </td>

                    <td>

                      <button
                        style={{
                          ...buttonStyle,
                          background:r.done
                            ? '#16a34a'
                            : '#d97706'
                        }}
                        onClick={() => load(skip,r)}
                      >
                        {r.done
                          ? 'Résolu · Rouvrir'
                          : 'À traiter · Résoudre'}
                      </button>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          <div style={{marginTop:20}}>

            <button
              style={buttonStyle}
              disabled={!skip}
              onClick={() => load(skip-30)}
            >
              Précédent
            </button>

            <button
              style={buttonStyle}
              disabled={skip+30 >= data.total}
              onClick={() => load(skip+30)}
            >
              Suivant
            </button>

          </div>

        </>

      )}

    </main>
  );
}

`;

// =========================================
// INSTALLATION AUTOMATIQUE
// =========================================

const changes = {};
const old = {};

function change(f, from, to) {

  const s = changes[f] ?? read(f);

  if (!s.includes(from)) {

    throw Error(
      'Version incompatible ' + f + ' ' + from
    );
  }

  old[f] = read(f);

  changes[f] = s.replace(
    from,
    () => to
  );
}

const app = 'backend/app.js';

const login =
  'backend/app-routes/login.js';

const src = 'frontend/src/';

const server =
  'backend/diagnostic.js';

const client =
  src + 'Diagnostics.js';

if (
  [backup, server, client].some(
    f => fs.existsSync(f)
  )
) {
  throw Error(
    'Deja installe ou sauvegarde existante'
  );
}

// Création des nouveaux fichiers

changes[server] =
  'module.exports = ' + install.toString();

changes[client] = ui;

// Modification app.js

change(
  app,

  'app.use(cors());',

  `app.use(cors());

require('./diagnostic')(
  app,
  mongoose,
  authAdminOrInscripteurOrPaiementManager
);`
);

// Gestion des erreurs Express

change(

  app,

  'app.listen(PORT,',

  `
app.use((err, req, res, next) => {

  if (res.headersSent) {
    return next(err);
  }

  if (!req.path.startsWith('/api/')) {
    return next(err);
  }

  const large =
    err.code === 'LIMIT_FILE_SIZE' ||
    err.status === 413;

  const status =
    large
      ? 413
      : err.name === 'MulterError'
        ? 400
        : err.status >= 400 && err.status < 600
          ? err.status
          : 500;

  res.locals.diag =
    /^Mongo/.test(err.name)
      ? 'DB-001'
      : err.name === 'MulterError'
        ? 'FILE-001'
        : 'EXPRESS';

  res.status(status).json({

    message:
      large
        ? 'Fichier trop volumineux'
        : status >= 500
          ? 'Service indisponible'
          : 'Requête invalide',

    ref: res.get('X-Request-Id')
  });
});

app.listen(PORT,`
);

// =========================================
// DIAGNOSTIC LOGIN PROFESSEUR
// =========================================

change(

  login,

  'if (professeur && await professeur.comparePassword',

  `
      res.locals.diag =
        professeur
          ? 'PROF_PASSWORD'
          : 'NO_PROF_MATCH';

      if (professeur && await professeur.comparePassword`
);

change(

  login,

  'if (!professeur.actif) {',

  `if (!professeur.actif) {

          res.locals.inactive = true;
          res.locals.diag = 'PROF_INACTIVE';`
);

change(

  login,

  'if (matches.length > 1)',

  `if (matches.length > 1) {
          res.locals.duplicate = true;
        }

        if (matches.length > 1)`
);

changes[login] = changes[login]

  .replace(
    "res.locals.diag =\n        professeur",
    "res.locals.diag = res.locals.duplicate ? 'PROF_DUPLICATE' :\n        professeur"
  )

  .replaceAll(
    'if (check.blocked) {',
    "if (check.blocked) { res.locals.diag = 'ACCESS_LIMIT';"
  )

  .replace(
    '} catch (error) {',
    "} catch (error) { res.locals.diag = /^Mongo/.test(error.name) ? 'DB-001' : 'LOGIN_SERVER';"
  )

  .replace(
    /^ *console\.log\(.*(?:req\.body|normalizedEmail|passwordMatch).*$/gm,
    ''
  );

// =========================================
// INSTALLATION REACT ERROR BOUNDARY
// =========================================

change(

  src + 'index.js',

  'root.render(<App />);',

  'root.render(<Boundary><App /></Boundary>);'
);

changes[src + 'index.js'] =

  "import { Boundary } from './Diagnostics';\n" +

  changes[src + 'index.js'];

// =========================================
// ROUTE ADMIN
// =========================================

change(

  src + 'App.js',

  '<Routes>',

  `<Routes>
    <Route
      path="/admin/errors"
      element={<Diagnostics />}
    />`
);

changes[src + 'App.js'] =

  "import Diagnostics from './Diagnostics';\n" +

  changes[src + 'App.js'].replace(/^\uFEFF/, '');

// =========================================
// SIDEBAR ADMIN
// =========================================

change(

  src + 'components/Sidebar.js',

  'const adminNavigationItems = [',

  `const adminNavigationItems = [

    {
      path: '/admin/errors',
      label: 'Diagnostic',
      icon: AlertTriangle
    },`
);

// =========================================
// VALIDATION AVANT MODIFICATION
// =========================================

for (const s of Object.values(changes)) {

  require(
    './frontend/node_modules/@babel/parser'
  ).parse(s, {

    sourceType: 'unambiguous',

    plugins: ['jsx']
  });
}

// =========================================
// APPLICATION
// =========================================

if (process.argv[2] === 'apply') {

  fs.writeFileSync(

    backup,

    JSON.stringify(old),

    {
      flag: 'wx',
      mode: 0o600
    }
  );

  console.log('Backup created successfully');

  for (const [f, s] of Object.entries(changes)) {

    write(f, s);

    console.log('Updated:', f);
  }

  console.log('Diagnostic installed successfully');

} else {

  console.log('Backend compatible');
  console.log('Frontend compatible');
  console.log('Login compatible');
  console.log('Sidebar compatible');
  console.log('Ready');
}
