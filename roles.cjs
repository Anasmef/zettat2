const fs = require('fs');

const dir = 'backup-roles-v2/';

const files = [
  'frontend/src/App.js',
  'frontend/src/components/Sidebar.js',
  'backend/badge.js'
];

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

// ======================================
// READ FILES
// ======================================

let [a, s, b] = files.map(
  file => fs.readFileSync(file, 'utf8')
);

if (
  !a.includes('import Dashboardmanager ') ||
  !a.includes('import ListeEtudiants ') ||
  !a.includes('Navigate') ||
  !b.includes('badge-grid') ||
  b.includes('guardFinance')
) {

  throw Error(
    'Version incompatible or already installed'
  );
}

// ======================================
// RESTORE ROUTES
// ======================================

function route(path, element) {

  const re = new RegExp(

    'path="' +
    path +
    '"\\s+element=\\{\\s*<BadgeV1\\s*/>\\s*\\}'

  );

  if (!re.test(a)) {

    throw Error(
      'Route incompatible: ' + path
    );

  }

  a = a.replace(

    re,

    'path="' +
    path +
    '" element={' +
    element +
    '}'

  );

  console.log('Route OK:', path);
}

// Dashboard manager original.

route(
  '/manager',
  '<Dashboardmanager />'
);

// Ancien lien manager.

route(
  '/dashboard/manager',
  '<Navigate replace to="/manager" />'
);

// Espace inscription.

route(
  '/admin/inscripteurs',
  '<Navigate replace to="/liste-etudiants" />'
);

// Paiement réservé à Admin et Inscripteur.

route(

  '/paiements-badge',

  `['admin', 'inscripteur'].includes(
    localStorage.getItem('role')
  )

    ? <BadgeV1 />

    : <Navigate

        replace

        to={
          localStorage.getItem('role')
          === 'paiement_manager'

            ? '/manager'

            : '/login'
        }

      />`

);

// Protéger également les anciennes pages
// qui redirigent vers le nouveau paiement.

for (const path of [

  '/admin/Manager',
  '/ajouter-paiement',
  '/liste-paiements',
  '/paiements-exp'

]) {

  route(
    path,
    '<Navigate replace to="/paiements-badge" />'
  );

}

console.log('Manager dashboard restored');

// ======================================
// RESTORE MANAGER SIDEBAR
// ======================================

const marker =
  /const navigationItems\s*=\s*getNavigationItems\(\)/;

if (
  !marker.test(s) ||
  !s.includes('paiements-badge')
) {

  throw Error(
    'Sidebar compatibility problem'
  );

}

s =

  "import ManagerMenu from './Sidebarmanager';\n"

  +

  s.replace(

    marker,

    `if (userRole === 'paiement_manager') {

      return <ManagerMenu />;

    }

    $&`

  );

console.log('Manager sidebar restored');

// ======================================
// BACKEND FINANCIAL PERMISSIONS
// ======================================

b = b.replace(

  /app\.use\s*\(/,

  `
  function guardFinance(req, res, next) {

    if (req.method === 'OPTIONS') {
      return next();
    }

    return auth(req, res, () => {

      if (

        !req.user?._id ||

        ![
          'admin',
          'inscripteur'
        ].includes(req.userRole)

      ) {

        return res.status(403).json({

          message:
            'Accès financier refusé'

        });

      }

      next();

    });

  }

  app.use(

    [

      '/api/badge',

      '/api/badge-grid',

      '/api/paiements',

      '/api/paiements-mensuels',

      '/api/paiement-manager',

      '/api/etudiants/:id/finance',

      '/api/etudiants/:id/frais-inscription'

    ],

    guardFinance

  );

  $&`

);

if (!b.includes('function guardFinance')) {

  throw Error(
    'Backend protection failed'
  );

}

console.log('Financial API protected');

// ======================================
// SYNTAX VALIDATION
// ======================================

const out = [a, s, b];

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

out.forEach((content, index) => {

  parser.parse(content, {

    sourceType: 'unambiguous',

    plugins: ['jsx']

  });

  console.log(
    'OK:',
    files[index]
  );

});

console.log('All checks passed');

// ======================================
// APPLY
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

      require('path').dirname(
        dir + file
      ),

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

  files.forEach((file, index) => {

    fs.writeFileSync(
      file,
      out[index],
      'utf8'
    );

    console.log('Updated:', file);

  });

  console.log(
    'Manager restored successfully'
  );

} else {

  console.log(
    'Ready - no files modified'
  );

}