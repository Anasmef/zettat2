const fs = require('fs');
const path = require('path');

const A = 'backend/badge.js';

const B =
  'frontend/src/pages/BadgeV1.js';

const C =
  'frontend/src/pages/BadgeGeneratorModern.js';

const dir = 'backup-simple-v1/';

const files = [A, B, C];

const read = f =>
  fs.readFileSync(f, 'utf8');

// ======================================
// ROLLBACK
// ======================================

if (process.argv[2] === 'rollback') {

  for (const file of files) {

    if (!fs.existsSync(dir + file)) {
      throw Error(
        'Backup missing: ' + file
      );
    }

  }

  for (const file of files) {

    fs.copyFileSync(
      dir + file,
      file
    );

    console.log('Restored:', file);
  }

  console.log('Rollback successful');

  process.exit();
}

let s = read(A);

function edit(search, replacement) {

  const result = s.replace(
    search,
    replacement
  );

  if (result === s) {

    throw Error(
      'Compatibility problem: ' +
      search
    );

  }

  s = result;
}

// ======================================
// 1. SUPPRIMER MOTIF OBLIGATOIRE
// ======================================

edit(
  /reason\.length\s*<\s*3\s*\|\|\s*/,
  ''
);

edit(
  /reason\.length\s*>=\s*3\s*&&\s*/,
  ''
);

s = s.replace(
  'Vérifiez le tarif et le motif',
  'Vérifiez le tarif'
);

s = s.replace(
  'Montant ou motif invalide',
  'Montant invalide'
);

console.log('Backend motif removed');

// ======================================
// 2. BADGES DE LA DERNIERE ANNEE
// ======================================

if (s.includes('/api/badge-students')) {
  throw Error('Already installed');
}

edit(

  /function handler\s*\(staff\)/,

  `
app.get(
  '/api/badge-students',
  auth,

  async (req, res) => {

    res.set(
      'Cache-Control',
      'private, no-store'
    );

    if (global.maintenanceMode) {
      return res.sendStatus(503);
    }

    if (
      !req.user?._id ||

      ![
        'admin',
        'inscripteur',
        'paiement_manager'
      ].includes(req.userRole)
    ) {

      return res.sendStatus(403);
    }

    try {

      const filter = {
        hidden: {
          $ne: true
        }
      };

      const years = await E.distinct(
        'anneeScolaire',
        filter
      );

      const year = years

        .filter(y =>

          typeof y === 'string' &&

          /^\\d{4}[-/]\\d{4}$/.test(y) &&

          +y.slice(5) ===
          +y.slice(0, 4) + 1

        )

        .map(y =>
          y.replace('-', '/')
        )

        .sort()

        .pop();

      if (!year) {

        return res.json({
          year: '',
          items: []
        });
      }

      const items = await E.find({

        ...filter,

        anneeScolaire: {

          $in: [
            year,
            year.replace('/', '-')
          ]

        }

      })

      .select(
        'nomComplet niveau image cin codeMassar autorise anneeScolaire'
      )

      .sort({
        nomComplet: 1
      })

      .lean();

      res.json({
        year,
        items
      });

    } catch (error) {

      console.error(
        'Badge students error',
        error.name
      );

      res.status(500).json({
        message: 'Liste indisponible'
      });

    }

  }
);

$&`
);

const backend = s;

console.log('Latest school year API ready');

// ======================================
// 3. GENERATEUR DE BADGES
// ======================================

s = read(C);

edit(

  /const \[anneeScolaire, setAnneeScolaire\] = useState\(\(\) => \{[\s\S]*?\}\);/,

  "const [anneeScolaire,setAnneeScolaire] = useState('');"

);

edit(
  "fetch('/api/etudiants',",
  "fetch('/api/badge-students',"
);

edit(

  'setEtudiants(data);',

  `
  if (!Array.isArray(data.items)) {

    throw Error(
      'Vérifiez la version du serveur'
    );

  }

  setSelectedIds([]);

  setAnneeScolaire(data.year);

  setEtudiants(data.items);
  `
);

edit(
  'Cartes Étudiants PVC',

  'Cartes Étudiants PVC · {anneeScolaire || "Aucune année"}'
);

// Supprimer l'ancienne année fixe.

edit(

  /const \[tempAnnee,[\s\S]*?const handleSave = \(\) => \{/,

  'const handleSave = () => {'

);

edit(

  /const finalAnnee =[\s\S]*?setAnneeUnlocked\(false\);/,

  'setShowConfig(false);'

);

edit(
  'onMouseUp={handleSecretSelect}',
  ''
);

edit(
  'setAnneeUnlocked(false);',
  ''
);

edit(

  /\{\/\* Année scolaire \*\/\}[\s\S]*?(?=\s*<\/div>\s*<div className="modal-actions">)/,

  `
  <div className="modal-section">

    <label className="modal-label">
      Année scolaire
    </label>

    <p
      style={{
        padding: '12px',
        background: '#f8fafc',
        color: '#334155',
        borderRadius: '8px'
      }}
    >
      {anneeScolaire || 'Aucune année'}
    </p>

  </div>
  `
);

const generator = s;

console.log('Badge generator updated');

// ======================================
// 4. SIMPLIFICATION PAIEMENTS
// ======================================

s = read(B);

// Supprimer motif tarif.

edit(
  /<input\b[^>]*name="motif"[^>]*\/>/,
  ''
);

// Supprimer motif correction paiement.

edit(

  /\{edit.action\s*===\s*'Modifier'\s*&&\s*\(?\s*<input\s+name="reason"[^>]*\/>\s*\)?\}/,

  ''
);

edit(
  /form.get\('motif'\)/,
  "''"
);

edit(

  /(?:event|e)\.target.elements.reason\?\.value\s*\|\|\s*''/,

  "''"
);

console.log('Frontend motif removed');

// ======================================
// 5. SUPPRIMER LES CARTES STATISTIQUES
// ======================================

edit(

  /<div className="gridStats">[\s\S]*?(?=\{rows.length\s*>\s*valid.length)/,

  ''
);

// Supprimer les calculs inutilisés.

edit(

  /const sums\s*=[\s\S]*?(?=async function excel)/,

  ''
);

console.log('Statistics cards removed');

// ======================================
// 6. UNE SEULE LISTE ACTIONS
// ======================================

edit(

  /<div>\s*\{\[\s*'Valider'[\s\S]*?<\/div>/,

  `
  <select

    aria-label={'Action ' + x.mois}

    disabled={busy}

    value={
      edit?.x === x
        ? edit.action
        : ''
    }

    onChange={event => {

      const action =
        event.target.value;

      choose(

        action
          ? { x, action }
          : null

      );

      change('');

    }}

  >

    <option value="">
      Actions
    </option>

    {x.reste > 0 && (

      <option value="Valider">
        Solder
      </option>

    )}

    {x.reste > 0 && (

      <option value="En cours">
        Ajouter un versement
      </option>

    )}

    {x.paye > 0 && (

      <option value="Modifier">
        Corriger le cumul
      </option>

    )}

  </select>
  `
);

console.log('Actions simplified');

// ======================================
// 7. DESIGN SIMPLE
// ======================================

edit(

  /<div className="badgeV">/,

  '<div className={publicView ? "badgeV" : "badgeV cleanPay"}>'

);

edit(

  /<\/section>\s*<\/main>/,

  `
  <style>{\`

    .cleanPay.badgeV {

      background: #f6f7f9;
      min-height: 100vh;
      width: 100%;
    }

    .cleanPay .ak.staff {

      width: auto;
      max-width: none;
      min-width: 0;

      margin: 0;

      padding: 76px 16px 32px;

      transition: margin-left .2s;

      box-sizing: border-box;
    }

    /* SIDEBAR DESKTOP */

    @media(min-width: 769px) {

      .badgeV.cleanPay:has(.sidebar.show)
      .ak.staff {

        margin-left:
          var(--sidebar-width, 280px);

      }

    }

    /* EN-TETE */

    .cleanPay .ak .akTop,
    .cleanPay .ak > section {

      background: white;

      color: #243043;

      box-shadow: none;

      max-width: 1440px;

      border-radius: 0;

      padding: 16px;

    }

    .cleanPay .ak .akTop {

      border-bottom:
        1px solid #e5e7eb;

      border-radius: 10px 10px 0 0;
    }

    .cleanPay .ak .akTop img,
    .cleanPay .ak .akTop small {

      display: none;

    }

    .cleanPay .ak .akTop h1 {

      font-size: 21px;

      font-weight: 650;

      color: #243043;

    }

    .cleanPay .ak h2 {

      font-size: 17px;

      color: #243043;

      font-weight: 600;

    }

    /* BOUTONS ET INPUTS */

    .cleanPay .ak :is(
      button,
      select,
      input,
      summary
    ) {

      font-size: 14px;

      border-radius: 7px;

      border:
        1px solid #dbe0e7;

      background: white;

      color: #243043;

      padding: 9px;

      min-height: 42px;

      max-width: 100%;

      min-width: 0;

      font-weight: 500;

      box-shadow: none;

    }

    .cleanPay .ak button:hover {

      background: #f1f5f9;

      border-color: #94a3b8;

    }

    .cleanPay .ak form button[type=submit],

    .cleanPay .ak form
    button:first-of-type:not([type=button]),

    .cleanPay .ak fieldset button:last-child {

      background: #254873;

      color: white;

      border-color: #254873;

    }

    .cleanPay .ak input:focus,
    .cleanPay .ak select:focus {

      outline: 2px solid #bfdbfe;

      border-color: #64748b;

      box-shadow: none;

    }

    /* SUPPRIMER LES DECORATIONS */

    .cleanPay .ak .akCount,
    .cleanPay .ak .gridLegend {

      display: none;

    }

    .cleanPay .ak .akCash strong,
    .cleanPay .ak .mobileAmounts strong,
    .cleanPay .ak .name {

      color: #243043 !important;

    }

    .cleanPay .ak .mobileAmounts,
    .cleanPay .ak article form,
    .cleanPay .ak summary,
    .cleanPay .ak .sheet th {

      background: #f7f8fa;

      color: #243043;

    }

    .cleanPay .ak summary {

      border: 0;

      border-bottom:
        1px solid #e5e7eb;

      font-weight: 600;

      cursor: pointer;

    }

    .cleanPay .ak details {

      padding-top: 8px;

    }

    /* MENSUALITES */

    .cleanPay .ak .cardGridStudent,
    .cleanPay .ak article {

      border: 0;

      border-radius: 0;

      border-bottom:
        1px solid #e5e7eb;

      box-shadow: none;

      padding: 12px 0;

    }

    .cleanPay .ak article {

      grid-template-columns:
        1fr auto;

      gap: 10px;

      margin: 0;

    }

    .cleanPay .ak article > select {

      grid-column: 1/-1;

      width: 100%;

    }

    .cleanPay .ak article > b {

      font-size: 12px;

      font-weight: 500;

      padding: 5px 9px;

    }

    .cleanPay .ak article > strong {

      font-size: 14px;

      font-weight: 600;

    }

    /* TABLEAU EXCEL */

    .cleanPay .ak .dot {

      background: white !important;

      border: 1px solid #e5e7eb;

      font-size: 14px;

      border-radius: 6px;

    }

    .cleanPay .ak .sheet {

      max-width: 100%;

      overflow: auto;

      border-radius: 8px;

      border: 1px solid #e5e7eb;

    }

    .cleanPay .ak .sheet th {

      font-size: 13px;

      font-weight: 600;

      background: #f1f5f9;

    }

    .cleanPay .ak .sheet td {

      font-size: 13px;

    }

    .cleanPay .ak .gridFilters {

      gap: 6px;

    }

    .cleanPay .ak .gridFilters button {

      font-size: 13px;

      background: white;

      color: #243043;

    }

    .cleanPay .ak .name {

      border: 0;

      background: transparent;

      text-align: left;

      font-weight: 600;

    }

    .cleanPay .ak .name:hover {

      text-decoration: underline;

    }

    /* GRAND ECRAN */

    @media(min-width: 1250px) {

      .cleanPay .ak.staff article {

        grid-template-columns:

          135px

          110px

          minmax(0, 1fr)

          175px;

      }

      .cleanPay .ak.staff article > select,

      .cleanPay .ak.staff article .akCash {

        grid-column: auto;

      }

    }

    /* TELEPHONE */

    @media(max-width: 768px) {

      .cleanPay .ak.staff {

        margin-left: 0 !important;

        width: 100%;

        padding: 72px 6px 24px;

      }

      .cleanPay .ak > section {

        padding: 12px;

      }

      .cleanPay .ak .akTop {

        padding: 14px 12px;

      }

      .cleanPay .ak .akTop h1 {

        font-size: 19px;

      }

      .cleanPay .ak :is(input, select) {

        font-size: 16px;

        width: 100%;

      }

      .cleanPay .ak .gridFilters
      :is(select, button) {

        flex: 1 1 44%;

      }

      .cleanPay .ak .gridFilters input {

        flex: 1 1 100%;

      }

      .cleanPay .ak .dot {

        font-size: 12px;

        padding: 4px;

        min-width: 0;

      }

      .cleanPay .ak .mobileAmounts {

        padding: 8px 0;

        background: white;

      }

      .cleanPay .ak .cardGridStudent {

        padding: 14px 0;

        margin: 0;

      }

      .cleanPay .ak .akCash strong {

        font-size: 12px;

      }

    }

  \`}</style>

  </section>
  </main>
  `
);

const frontend = s;

console.log('Simple design ready');
console.log('Sidebar layout ready');
console.log('Mobile layout ready');

// ======================================
// VALIDATION
// ======================================

const parser = require(

  require.resolve(
    '@babel/parser',

    {
      paths: [
        process.cwd() + '/frontend'
      ]
    }
  )
);

for (const code of [
  backend,
  frontend,
  generator
]) {

  parser.parse(code, {

    sourceType: 'unambiguous',

    plugins: ['jsx']

  });

}

console.log('Backend syntax OK');
console.log('Frontend syntax OK');
console.log('Badge generator syntax OK');

// ======================================
// APPLICATION
// ======================================

if (process.argv[2] === 'apply') {

  if (fs.existsSync(dir)) {

    throw Error(
      'Backup already exists'
    );

  }

  fs.mkdirSync(dir);

  for (const file of files) {

    fs.mkdirSync(

      path.dirname(dir + file),

      {
        recursive: true
      }

    );

    fs.copyFileSync(
      file,
      dir + file
    );

  }

  console.log('Backup created successfully');

  fs.writeFileSync(
    A,
    backend,
    'utf8'
  );

  fs.writeFileSync(
    B,
    frontend,
    'utf8'
  );

  fs.writeFileSync(
    C,
    generator,
    'utf8'
  );

  console.log('Updated:', A);
  console.log('Updated:', B);
  console.log('Updated:', C);

  console.log(
    'Simple design installed successfully'
  );

} else {

  console.log(
    'Ready - no files modified'
  );

}