const fs = require('fs');
const path = require('path');

const backup = 'backup-iphone-v1';

const swFile = 'frontend/public/service-worker.js';

const studentFile =
  'frontend/src/pages/EtudiantPublic.js';

const files = [swFile, studentFile];

// =======================================
// ROLLBACK
// =======================================

if (process.argv[2] === 'rollback') {

  for (const file of files) {

    const saved = path.join(backup, file);

    if (!fs.existsSync(saved)) {
      throw Error('Backup not found: ' + saved);
    }
  }

  for (const file of files) {

    fs.copyFileSync(
      path.join(backup, file),
      file
    );

    console.log('Restored:', file);
  }

  console.log('Rollback successful');
  process.exit();
}

// =======================================
// VERIFICATION
// =======================================

for (const file of files) {

  if (!fs.existsSync(file)) {
    throw Error('File missing: ' + file);
  }
}

let sw = fs.readFileSync(swFile, 'utf8');

let student = fs.readFileSync(
  studentFile,
  'utf8'
);

const originalSW = sw;
const originalStudent = student;

// =======================================
// FIX IPHONE / SAFARI / CHROME
// =======================================

const navigationBlock =
  /if\s*\(req\.mode\s*===\s*['"]navigate['"]\)\s*\{[\s\S]*?return;\s*\}/;

if (navigationBlock.test(sw)) {

  sw = sw.replace(
    navigationBlock,

    `// Navigation directe par le navigateur.
  // Compatible avec les liens QR et Safari.

  if (req.mode === 'navigate') return;`
  );

  console.log('Navigation interception removed');

} else if (
  sw.includes("if (req.mode === 'navigate') return;")
) {

  console.log('Navigation already corrected');

} else {

  throw Error(
    'Unknown service worker structure'
  );
}

// Nouvelle version du cache.

sw = sw.replace(
  /alfred-kastler-v2\b/g,
  'alfred-kastler-v3'
);

// Ne supprimer que les anciens caches
// appartenant à cette application.

sw = sw.replace(
  'names.filter((n) => n !== CACHE_NAME)',
  "names.filter((n) => n.startsWith('alfred-kastler-') && n !== CACHE_NAME)"
);

// Éviter qu'une icône manquante empêche
// l'installation de la nouvelle version.

sw = sw.replace(
  'cache.addAll(STATIC_CACHE)',

  `Promise.all(
        STATIC_CACHE.map(url =>
          cache.add(url).catch(() => null)
        )
      )`
);

if (sw.includes('Pas de connexion')) {
  throw Error(
    'Old text response still exists'
  );
}

console.log('Service worker OK');

// =======================================
// MENSUALITES FERMEES PAR DEFAUT
// =======================================

let found = false;

student = student.replace(
  /<details\b[^>]*>\s*(?=<summary\b[^>]*>\s*Suivi des mensualités)/g,

  block => {

    found = true;

    return block.replace(
      /\s+open(?:\s*=\s*\{true\})?(?=\s*>)/,
      ''
    );
  }
);

if (!found) {
  throw Error(
    'Suivi des mensualités section not found'
  );
}

if (student !== originalStudent) {

  console.log(
    'Monthly section closed by default'
  );

} else {

  console.log(
    'Monthly section already closed'
  );
}

// =======================================
// VALIDATION JAVASCRIPT
// =======================================

const parser = require(
  require.resolve('@babel/parser', {
    paths: [process.cwd() + '/frontend']
  })
);

parser.parse(student, {
  sourceType: 'module',
  plugins: ['jsx']
});

new (require('vm').Script)(sw);

console.log('React syntax OK');
console.log('Service worker syntax OK');

// =======================================
// APPLY
// =======================================

if (process.argv[2] === 'apply') {

  if (
    sw === originalSW &&
    student === originalStudent
  ) {

    console.log('Already corrected');
    process.exit();
  }

  if (fs.existsSync(backup)) {

    throw Error(
      'Backup already exists - stopped'
    );
  }

  for (const file of files) {

    const destination =
      path.join(backup, file);

    fs.mkdirSync(
      path.dirname(destination),
      { recursive: true }
    );

    fs.copyFileSync(
      file,
      destination
    );
  }

  console.log('Backup created successfully');

  fs.writeFileSync(
    swFile,
    sw,
    'utf8'
  );

  fs.writeFileSync(
    studentFile,
    student,
    'utf8'
  );

  console.log('Updated:', swFile);
  console.log('Updated:', studentFile);

  console.log('iPhone fix applied successfully');

} else {

  console.log('Ready - no files modified');
}