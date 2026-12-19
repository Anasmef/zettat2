const fs = require('fs');
const path = require('path');

const backup = 'backup-inscripteur-only/';

const appFile = 'frontend/src/App.js';

const sidebarFile =
  'frontend/src/components/Sidebar.js';

const files = [appFile, sidebarFile];

// ===================================
// ROLLBACK
// ===================================

if (process.argv[2] === 'rollback') {

  for (const file of files) {

    if (!fs.existsSync(backup + file)) {
      throw Error('Backup missing: ' + file);
    }

  }

  for (const file of files) {

    fs.copyFileSync(
      backup + file,
      file
    );

    console.log('Restored:', file);
  }

  console.log('Rollback successful');

  process.exit();
}

let app = fs.readFileSync(
  appFile,
  'utf8'
);

let sidebar = fs.readFileSync(
  sidebarFile,
  'utf8'
);

// ===================================
// 1. REDIRECTION INSCRIPTEUR
// ===================================

const route =
  /path="\/admin\/inscripteurs"\s+element=\{\s*<Navigate\s+replace\s+to="\/liste-etudiants"\s*\/>\s*\}/;

if (!route.test(app)) {

  throw Error(
    'Inscripteur route incompatible'
  );

}

app = app.replace(

  route,

  'path="/admin/inscripteurs" element={<Navigate replace to="/paiements-badge" />}'

);

console.log(
  'Inscripteur redirection OK'
);

// ===================================
// 2. SIDEBAR INSCRIPTEUR
// ===================================

const navigation =
  /const inscripteurNavigationItems\s*=\s*\[[\s\S]*?\];/;

if (!navigation.test(sidebar)) {

  throw Error(
    'Inscripteur navigation not found'
  );

}

sidebar = sidebar.replace(

  navigation,

  `const inscripteurNavigationItems = [];`

);

console.log(
  'Old inscripteur menu removed'
);

// Le lien Paiements est déjà ajouté
// par le précédent script badge.cjs.

if (
  !sidebar.includes('/paiements-badge')
) {

  throw Error(
    'Payment link missing'
  );

}

// ===================================
// 3. GARANTIR UN SEUL LIEN
// ===================================

const menuRender =
  /navigationItems\.map\(\(item\)\s*=>/;

if (!menuRender.test(sidebar)) {

  throw Error(
    'Sidebar rendering incompatible'
  );

}

sidebar = sidebar.replace(

  menuRender,

  `(
    userRole === 'inscripteur'

      ? [{
          path: '/paiements-badge',
          label: 'Paiements par badge',
          icon: QrCode
        }]

      : navigationItems

  ).map((item) =>`

);

// Éviter l'affichage temporaire
// du menu administrateur au chargement.

sidebar = sidebar.replace(

  /const \[userRole,\s*setUserRole\]\s*=\s*useState\(''\);/,

  `const [userRole, setUserRole] = useState(
    () => localStorage.getItem('role') || ''
  );`

);

console.log(
  'Single payment menu OK'
);

// ===================================
// 4. VERIFICATION MANAGER
// ===================================

if (!app.includes('<Dashboardmanager')) {

  throw Error(
    'Manager dashboard not found'
  );

}

if (!sidebar.includes('QrCode')) {

  throw Error('QrCode icon missing');

}

console.log('Manager dashboard preserved');

console.log('Admin menu preserved');

// ===================================
// 5. VALIDATION
// ===================================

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

for (const code of [app, sidebar]) {

  parser.parse(code, {

    sourceType: 'module',

    plugins: ['jsx']

  });

}

console.log('React syntax OK');

// ===================================
// 6. APPLY
// ===================================

if (process.argv[2] === 'apply') {

  if (fs.existsSync(backup)) {

    throw Error(
      'Backup already exists'
    );

  }

  for (const file of files) {

    fs.mkdirSync(

      path.dirname(backup + file),

      {
        recursive: true
      }

    );

    fs.copyFileSync(
      file,
      backup + file
    );

  }

  console.log('Backup created successfully');

  fs.writeFileSync(
    appFile,
    app,
    'utf8'
  );

  fs.writeFileSync(
    sidebarFile,
    sidebar,
    'utf8'
  );

  console.log('Updated:', appFile);

  console.log('Updated:', sidebarFile);

  console.log(
    'Inscripteur payment menu installed successfully'
  );

} else {

  console.log(
    'Ready - no files modified'
  );

}