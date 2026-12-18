const fs = require('fs');
const path = require('path');

const root = 'backup-badge-v1/';
const files = {};

const read = f => fs.readFileSync(f, 'utf8');

// =====================================
// ROLLBACK
// =====================================

if (process.argv[2] === 'rollback') {
  const list = JSON.parse(read(root + 'list.json'));

  for (const f of list) {
    fs.copyFileSync(root + f, f);
  }

  console.log('Original sources restored');
  console.log('Database unchanged');
  process.exit();
}

function edit(file, search, replacement) {
  const source = files[file] ?? read(file);
  const result = source.replace(search, replacement);

  if (result === source) {
    throw Error('Compatibility problem: ' + file);
  }

  files[file] = result;
}

// =====================================
// BACKEND
// =====================================

function install(app, db, E, P, L, auth, student) {

  const cents = value => {
    if (!/^\d{1,8}([.,]\d{1,2})?$/.test(String(value))) {
      return NaN;
    }

    return Math.round(
      Number(String(value).replace(',', '.')) * 100
    );
  };

  // Désactiver les anciennes écritures
  // sans supprimer les anciennes données.

  app.use(
    ['/api/paiements', '/api/paiements-mensuels'],
    (req, res, next) => {

      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
      }

      return res.status(409).json({
        message: 'Utilisez Paiements par badge'
      });
    }
  );

  function handler(staff) {

    return async (req, res) => {

      if (global.maintenanceMode) {
        return res.sendStatus(503);
      }

      res.set('Cache-Control', 'private, no-store');

      const fail = (message, status = 400) =>
        res.status(status).json({ message });

      try {

        if (
          staff &&
          (
            !req.user?._id ||
            ![
              'admin',
              'paiement_manager',
              'inscripteur'
            ].includes(req.userRole)
          )
        ) {
          return fail('Accès refusé', 403);
        }

        const id = String(
          req.etudiantId || req.params.id || ''
        ).trim();

        const hex = /^[a-f\d]{24}$/i.test(id);

        if (
          !hex &&
          (
            !staff ||
            req.method === 'POST' ||
            !id ||
            id.length > 50
          )
        ) {
          return fail('Badge invalide');
        }

        const list = await E.find(
          hex ? { _id: id } : { codeMassar: id }
        ).limit(2).lean();

        if (list.length !== 1) {
          return fail(
            'Élève introuvable ou code ambigu',
            404
          );
        }

        const e = list[0];

        const {
          nomComplet,
          niveau,
          image,
          anneeScolaire: year,
          actif,
          autorise
        } = e;

        const start = Number(year?.slice(0, 4));

        if (
          !/^\d{4}\/\d{4}$/.test(year) ||
          year !== start + '/' + (start + 1)
        ) {
          return fail('Année scolaire à vérifier', 409);
        }

        const key = e._id + ':' + year;

        const collection =
          db.connection.collection('badge_v1');

        const document = await collection.findOne({
          _id: key
        });

        const version = document?.v || 0;
        const journal = document?.journal || [];

        const du = cents(e.mensualite);

        const rows = Array.from(
          { length: 10 },
          (_, i) => ({
            mois:
              (i < 4 ? start : start + 1) +
              '-' +
              String((i + 8) % 12 + 1).padStart(2, '0'),
            paye: 0
          })
        );

        let erreur =
          !(du > 0) ||
          (document && document.du !== du)
            ? 'Mensualité à vérifier à l’inscription'
            : '';

        // Vérification des anciens paiements
        // qui ne disposent pas d'une répartition précise.

        const anciens = await L.find({
          etudiant: e._id
        }).lean();

        for (const p of anciens) {

          const date = new Date(p.moisDebut);

          const k =
            date.getUTCFullYear() * 12 +
            date.getUTCMonth();

          if (
            !p.moisDebut ||
            !Number.isFinite(k) ||
            !(p.nombreMois > 0) ||
            (
              k < start * 12 + 18 &&
              k + Number(p.nombreMois) > start * 12 + 8
            )
          ) {
            erreur = 'Ancien paiement à rapprocher';
          }
        }

        // Lecture des mensualités existantes.

        const paiements = await P.find({
          etudiant: e._id,
          type: 'mensuel'
        }).lean();

        for (const p of paiements) {

          if (
            p.anneeScolaire === year &&
            !p.moisConcernes?.length
          ) {
            erreur = 'Mois manquant';
          }

          for (const m of p.moisConcernes || []) {

            const row = rows.find(
              x => x.mois === m.mois
            );

            if (!row) {
              if (p.anneeScolaire === year) {
                erreur = 'Mois incohérent';
              }
              continue;
            }

            if (p.anneeScolaire !== year) {
              erreur = 'Année incohérente';
              continue;
            }

            if (
              p.typePaiement === 'Chèque' &&
              p.statutCheque !== 'Encaissé'
            ) {
              if (
                !['Rejeté', 'Expiré'].includes(
                  p.statutCheque
                )
              ) {
                erreur = 'Chèque à vérifier';
              }

              continue;
            }

            row.paye += cents(m.montantPaye);
          }
        }

        // Calcul du solde.

        for (const row of rows) {

          for (const event of journal) {
            if (event.mois === row.mois) {
              row.paye += event.delta;
            }
          }

          row.reste = du - row.paye;

          if (
            !Number.isSafeInteger(row.paye) ||
            row.paye < 0 ||
            row.reste < 0
          ) {
            erreur = 'Historique à vérifier';
          }

          row.statut =
            row.reste === 0 ? 'Payé' : 'En cours';
        }

        const info = {
          nomComplet,
          niveau,
          image,
          anneeScolaire: year,
          actif,
          autorise
        };

        // API publique sans données financières.

        if (!staff) {
          return res.json({
            ...info,
            mois: erreur
              ? []
              : rows.map(({ mois, statut }) => ({
                  mois,
                  statut
                }))
          });
        }

        // Consultation administration.

        if (req.method !== 'POST') {
          return res.json({
            ...info,
            id: e._id,
            codeMassar: e.codeMassar,
            du,
            v: version,
            journal,
            mois: rows,
            erreur
          });
        }

        if (erreur) {
          return fail(erreur, 409);
        }

        const body = req.body || {};

        const row = rows.find(
          x => x.mois === body.mois
        );

        if (
          !row ||
          body.v !== version ||
          body.year !== year ||
          body.du !== du ||
          body.before !== row.paye
        ) {
          return fail(
            'Actualisez la fiche avant de continuer',
            409
          );
        }

        const montant = cents(body.amount);

        const reason = String(
          body.reason || ''
        ).trim();

        let delta;

        if (body.action === 'Valider') {

          delta = row.reste;

        } else if (body.action === 'En cours') {

          delta = montant;

        } else if (
          body.action === 'Modifier' &&
          reason.length >= 3 &&
          reason.length <= 250
        ) {

          delta = montant - row.paye;
        }

        if (
          !Number.isSafeInteger(delta) ||
          !delta ||
          delta > row.reste ||
          delta < -row.paye
        ) {
          return fail('Montant ou motif invalide');
        }

        const event = {
          mois: row.mois,
          delta,
          action: body.action,
          reason: reason.slice(0, 250),
          date: new Date(),
          role: req.userRole,
          by: String(req.user._id)
        };

        // Protection contre les doubles clics
        // et les modifications simultanées.

        const result = await collection.updateOne(
          {
            _id: key,
            v: version
          },
          {
            $setOnInsert: { du },
            $inc: { v: 1 },
            $push: { journal: event }
          },
          {
            upsert: version === 0
          }
        );

        if (
          !result.modifiedCount &&
          !result.upsertedCount
        ) {
          return fail('Actualisez la fiche', 409);
        }

        return res.json({ ok: true });

      } catch (err) {

        if (err.code === 11000) {
          return fail('Actualisez la fiche', 409);
        }

        console.error('Badge', err.name, err.code);

        return fail(
          'Vérifiez l’historique avant de réessayer',
          500
        );
      }
    };
  }

  app.get(
    [
      '/api/etudiants/public/:id',
      '/etudiant/:id',
      '/public/:id'
    ],
    handler(false)
  );

  app.get(
    '/api/etudiant/paiements',
    student,
    handler(false)
  );

  app.get(
    '/api/badge/:id',
    auth,
    handler(true)
  );

  app.post(
    '/api/badge/:id',
    auth,
    handler(true)
  );
}

// =====================================
// INSTALLATION BACKEND
// =====================================

const src = 'frontend/src/';
const page = src + 'pages/';
const app = src + 'App.js';

files['backend/badge.js'] =
  'module.exports=' + install.toString();

edit(
  'backend/app.js',
  'app.use(express.json());',
  "$&\nrequire('./badge')(app,mongoose,Etudiant,Payment,Paiement,authAdminOrInscripteurOrPaiementManager,authEtudiant);"
);

edit(
  'backend/app-routes/etudiants.js',
  'prixTotal: prixTotalNum,',
  `$&
  mensualite: Number(req.body.mensualite || 0),`
);

// =====================================
// FORMULAIRE INSCRIPTION
// =====================================

for (const name of [
  'ListeEtudiants',
  'ManagerEtudiants'
]) {

  edit(
    page + name + '.js',
    /<label>Année Scolaire \*<\/label>/,
    `<label>Mensualité nette (DH)</label>

    <input
      name="mensualite"
      required
      type="number"
      min="0.01"
      max="99999999"
      step="0.01"
      value={formAjout.mensualite ?? ''}
      onChange={handleChangeAjout}
    />

    $&`
  );
}

// =====================================
// ROUTES REACT
// =====================================

edit(
  app,
  /^/,
  "import BadgeV1 from './pages/BadgeV1';\n"
);

for (const route of [
  '/manager',
  '/dashboard/manager',
  '/admin/Manager',
  '/admin/inscripteurs',
  '/ajouter-paiement',
  '/liste-paiements',
  '/paiements-exp',
  '/etudiant/paiements',
  '/etudiant/:id'
]) {

  edit(
    app,
    new RegExp(
      '<Route\\s+path="' +
      route +
      '"\\s+element=\\{<\\w+\\s*/>\\}\\s*/>'
    ),
    '<Route path="' +
    route +
    '" element={<BadgeV1 ' +
    (route.startsWith('/etudiant/')
      ? 'publicView'
      : '') +
    ' />} />'
  );
}

edit(
  app,
  '<Routes>',
  '$&\n<Route path="/paiements-badge" element={<BadgeV1 />} />'
);

// =====================================
// SIDEBAR
// =====================================

edit(
  src + 'components/Sidebar.js',
  'const navigationItems = getNavigationItems();',
  `
  const navigationItems = getNavigationItems()
    .filter(i => ![
      '/ajouter-paiement',
      '/liste-paiements',
      '/paiements-exp',
      '/admin/inscripteurs',
      '/admin/Manager'
    ].includes(i.path));

  if ([
    'admin',
    'paiement_manager',
    'inscripteur'
  ].includes(userRole)) {

    navigationItems.push({
      path: '/paiements-badge',
      icon: QrCode,
      label: 'Paiements • Badge'
    });
  }
  `
);

// =====================================
// FRONTEND
// =====================================

files[page + 'BadgeV1.js'] = String.raw`
import React, {
  useState,
  useRef,
  useEffect
} from 'react';

import { useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import Sidebar from '../components/Sidebar';

const dh = n => (n / 100).toFixed(2) + ' DH';

async function api(path, body) {

  const headers = {};

  if (!path.includes('/public/')) {
    headers.Authorization =
      'Bearer ' + localStorage.getItem('token');
  }

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch('/api/' + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    cache: 'no-store'
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw Error(
      data?.message ||
      'Erreur serveur ' + response.status
    );
  }

  return data;
}

export default function BadgeV1({ publicView }) {

  const { id } = useParams();

  const [d, set] = useState(null);
  const [msg, tell] = useState('');
  const [code, input] = useState('');
  const [edit, choose] = useState(null);
  const [amount, change] = useState('');
  const [busy, lock] = useState(false);

  const cam = useRef(null);
  const seq = useRef(0);

  async function stop() {

    const camera = cam.current;

    cam.current = null;

    if (camera?.isScanning) {
      await camera.stop().catch(() => {});
    }
  }

  useEffect(() => {

    let active = true;

    set(null);
    tell('');

    if (publicView) {

      api(
        id
          ? 'etudiants/public/' + encodeURIComponent(id)
          : 'etudiant/paiements'
      )
      .then(data => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) tell('Fiche indisponible');
      });
    }

    return () => {
      active = false;
      stop();
    };

  }, [id, publicView]);

  async function load(raw) {

    const request = ++seq.current;

    set(null);
    choose(null);
    tell('');

    const text = raw.trim();

    const key =
      text.match(
        /\/etudiant\/([a-f0-9]{24})\/?(?:[?#].*)?$/i
      )?.[1] || text;

    if (!/^[\w-]{1,50}$/.test(key)) {
      return tell('Badge invalide');
    }

    try {

      const data = await api('badge/' + key);

      if (request === seq.current) {
        set(data);
        input('');
      }

    } catch (err) {

      if (request === seq.current) {
        tell(err.message);
      }
    }
  }

  async function scan() {

    if (cam.current) return;

    ++seq.current;

    set(null);
    choose(null);
    tell('');

    try {

      const camera = new Html5Qrcode('badge-camera');

      cam.current = camera;

      await camera.start(
        { facingMode: 'environment' },
        { fps: 8 },
        text => {

          if (cam.current === camera) {
            stop();
            load(text);
          }
        }
      );

      if (
        cam.current !== camera &&
        camera.isScanning
      ) {
        await camera.stop();
      }

    } catch {

      cam.current = null;

      tell(
        'Caméra indisponible. Vérifiez HTTPS et les permissions ou saisissez le code Massar.'
      );
    }
  }

  async function save(event) {

    event.preventDefault();

    if (busy) return;

    const { x, action } = edit;

    const reason =
      event.target.elements.reason?.value || '';

    lock(true);
    tell('');

    try {

      await api('badge/' + d.id, {
        action,
        amount,
        reason,
        mois: x.mois,
        before: x.paye,
        v: d.v,
        du: d.du,
        year: d.anneeScolaire
      });

      await load(d.id);

    } catch (err) {

      set(null);
      choose(null);

      tell(
        err.message +
        ' — Rescannez avant tout nouvel encaissement.'
      );

    } finally {
      lock(false);
    }
  }

  return (
    <div className="badgeV">

      <style>{'
      '.trim() + '.badgeV{background:#f1f5f9;min-height:100vh;color:#142b46}.badgeV main{padding:76px 16px}.badgeV section{max-width:980px;background:white;margin:auto;padding:18px;border-radius:18px;box-shadow:0 8px 32px #1234560d}.badgeV section :is(button,input){padding:10px;border:1px solid #cad5e5;border-radius:9px;margin:4px;max-width:100%;font-size:16px}.badgeV section button{background:#105b69;color:white;cursor:pointer}.badgeV button:disabled{opacity:.45}.badgeV article{padding:14px 0;border-bottom:1px solid #dde5ef;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.badgeV form{width:100%}.badgeV summary{cursor:pointer;padding:16px 0;font-weight:700}.badgeV fieldset{border:0;padding:0}.badgeV img{border-radius:14px}#badge-camera{max-width:360px;margin:auto}@media(min-width:769px){.badgeV:has(.sidebar.show)>main{margin-left:280px}}'}</style>

      {!publicView && (
        <Sidebar
          onLogout={() => {
            localStorage.removeItem('token');
            localStorage.removeItem('role');
            window.location.assign('/login');
          }}
        />
      )}

      <main>
        <section>

          {!publicView && (
            <>
              <h2>Paiements par badge</h2>

              <div id="badge-camera" />

              <form
                onSubmit={event => {
                  event.preventDefault();
                  stop();
                  load(code);
                }}
              >
                <fieldset disabled={busy}>

                  <button
                    type="button"
                    onClick={scan}
                  >
                    Scanner
                  </button>

                  <button
                    type="button"
                    onClick={stop}
                  >
                    Arrêter
                  </button>

                  <input
                    placeholder="Code Massar ou QR"
                    required
                    value={code}
                    onChange={e => input(e.target.value)}
                  />

                  <button>Rechercher</button>

                </fieldset>
              </form>
            </>
          )}

          <p role="alert" style={{ color: '#b42318' }}>
            {msg}
          </p>

          {d && (
            <>
              {d.image && (
                <img
                  src={d.image}
                  width="72"
                  alt=""
                />
              )}

              <h2>{d.nomComplet}</h2>

              <p>
                {d.niveau} · {d.anneeScolaire} {d.codeMassar}
              </p>

              {publicView && (
                <p>
                  {d.actif ? 'Actif' : 'Inactif'}
                  {' · '}
                  {d.autorise
                    ? 'Sortie autorisée'
                    : 'Sortie non autorisée'}
                </p>
              )}

              <details open={!publicView}>

                <summary>
                  Suivi des mensualités
                </summary>

                {d.erreur || !d.mois.length ? (

                  <p>
                    {d.erreur || 'Suivi indisponible'}
                  </p>

                ) : d.mois.map(x => (

                  <article key={x.mois}>

                    <strong>
                      {new Date(
                        x.mois + '-15'
                      ).toLocaleDateString(
                        'fr-FR',
                        {
                          month: 'long',
                          year: 'numeric'
                        }
                      )}
                    </strong>

                    <b
                      style={{
                        color:
                          x.statut === 'Payé'
                            ? '#087548'
                            : '#a34c05'
                      }}
                    >
                      {x.statut === 'Payé'
                        ? '🟢'
                        : '🟠'} {x.statut}
                    </b>

                    {!publicView && (
                      <>
                        <span>
                          Dû {dh(d.du)}
                          {' · '}
                          Versé {dh(x.paye)}
                          {' · '}
                          Reste {dh(x.reste)}
                        </span>

                        <div>
                          {[
                            'Valider',
                            'En cours',
                            'Modifier'
                          ].map(action => (

                            <button
                              key={action}
                              disabled={
                                busy ||
                                (
                                  action === 'Modifier'
                                    ? !x.paye
                                    : !x.reste
                                )
                              }
                              style={{
                                background:
                                  action === 'Valider'
                                    ? '#15803d'
                                    : action === 'Modifier'
                                      ? '#2563eb'
                                      : '#b45309'
                              }}
                              onClick={() => {
                                choose({ x, action });
                                change('');
                              }}
                            >
                              {action}
                            </button>

                          ))}
                        </div>

                        {edit?.x === x && (

                          <form onSubmit={save}>

                            {edit.action === 'Valider' ? (

                              'Encaisser le solde ' +
                              dh(x.reste)

                            ) : (

                              <>
                                <label>

                                  {edit.action === 'Modifier'
                                    ? 'Nouveau cumul versé'
                                    : 'Nouveau versement'}

                                  {' (DH)'}

                                  <input
                                    type="number"
                                    required
                                    step=".01"
                                    min={
                                      edit.action === 'Modifier'
                                        ? 0
                                        : 0.01
                                    }
                                    max={
                                      (
                                        edit.action === 'Modifier'
                                          ? d.du
                                          : x.reste
                                      ) / 100
                                    }
                                    value={amount}
                                    onChange={e =>
                                      change(e.target.value)
                                    }
                                  />

                                </label>

                                {edit.action === 'Modifier' && (

                                  <input
                                    name="reason"
                                    placeholder="Motif obligatoire"
                                    minLength={3}
                                    maxLength={250}
                                    required
                                  />

                                )}

                                <p>
                                  Reste après opération
                                  {' '}
                                  {dh(
                                    (
                                      edit.action === 'Modifier'
                                        ? d.du
                                        : x.reste
                                    ) -
                                    Math.round(
                                      Number(amount) * 100
                                    )
                                  )}
                                </p>
                              </>
                            )}

                            <button disabled={busy}>
                              Confirmer
                            </button>

                            <button
                              disabled={busy}
                              type="button"
                              onClick={() => choose(null)}
                            >
                              Annuler
                            </button>

                          </form>
                        )}

                      </>
                    )}

                  </article>

                ))}

              </details>

              {!publicView && (

                <details>

                  <summary>Journal badge</summary>

                  {d.journal.map((j, i) => (

                    <p key={i}>

                      {new Date(
                        j.date
                      ).toLocaleString('fr-FR')}

                      {' · '}{j.mois}
                      {' · '}{j.action}
                      {' · '}{dh(j.delta)}
                      {' · '}{j.role}
                      {' '}{j.by}
                      {' '}{j.reason}

                    </p>

                  ))}

                </details>

              )}

            </>
          )}

        </section>
      </main>

    </div>
  );
}
`;

// Normalisation du bloc CSS JSX.

files[page + 'BadgeV1.js'] =
  files[page + 'BadgeV1.js'].replace(
    /<style>\{'\s*'\.trim\(\) \+ /,
    '<style>{'
  );

// =====================================
// VALIDATION
// =====================================

const parser = require(
  require.resolve('@babel/parser', {
    paths: [process.cwd() + '/frontend']
  })
);

for (const [file, source] of Object.entries(files)) {

  parser.parse(source, {
    sourceType: 'unambiguous',
    plugins: ['jsx']
  });

  console.log('OK:', file);
}

console.log('Compatibility check successful');

// =====================================
// APPLY
// =====================================

if (process.argv[2] === 'apply') {

  if (
    fs.existsSync(root) ||
    fs.existsSync('backend/badge.js') ||
    fs.existsSync(page + 'BadgeV1.js')
  ) {
    throw Error('Already installed or backup exists');
  }

  const list = Object.keys(files).filter(
    file => fs.existsSync(file)
  );

  for (const file of list) {

    fs.mkdirSync(
      path.dirname(root + file),
      { recursive: true }
    );

    fs.copyFileSync(file, root + file);
  }

  fs.writeFileSync(
    root + 'list.json',
    JSON.stringify(list)
  );

  console.log('Backup created successfully');

  for (const file in files) {

    fs.writeFileSync(
      file,
      files[file],
      'utf8'
    );

    console.log('Updated:', file);
  }

  console.log('Badge payment installed successfully');

} else {

  console.log('Ready - no files modified');
}