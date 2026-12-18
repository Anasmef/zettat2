const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(f, 'utf8');

const backup = 'backup-api';

const files = [
  'frontend/package.json',
  'frontend/public/service-worker.js'
];

for (const f of fs.readdirSync('frontend/src', {
  recursive: true
})) {
  if (/\.[jt]sx?$/.test(f)) {
    files.push('frontend/src/' + f);
  }
}

const port = process.argv[2] || '5000';

if (!/^\d+$/.test(port) || +port < 1 || +port > 65535) {
  throw Error('Port incorrect');
}

const changes = new Map();

for (const f of files) {

  const old = read(f);
  let s = old;

  // Configuration du proxy React
  if (f.endsWith('package.json')) {

    const pkg = JSON.parse(old);

    pkg.proxy = 'http://127.0.0.1:' + port;

    s = JSON.stringify(pkg, null, 2) + '\n';

  } else {

    // Correction ListePresences
    if (f.endsWith('ListePresences.js')) {

      s = s.replace(
        /^const API_BASE = window\.location\.hostname.*;\r?\n/m,
        ''
      );

      s = s.replaceAll(
        '${API_BASE}http://localhost:5000/api',
        '/api'
      );
    }

    // Correction export Excel et images
    if (f.endsWith('ExportEtudiants.js')) {

      s = s.replace(
        /    const \{ protocol, hostname \} = window\.location;[\s\S]*?const origineBackend = .*?;/,
        '    const origineBackend = window.location.origin;'
      );

      s = s.replace(
        'http://localhost:5000/...',
        '/uploads/...'
      );
    }

    // Correction page maintenance
    if (f.endsWith('Etudiantpage.js')) {

      s = s.replace(
        /const API_URL = process\.env\.NODE_ENV[^;]+;/,
        "const API_URL = '/api';"
      );
    }

    // Suppression des configurations répétées
    s = s.replaceAll(
      "window.location.hostname === 'localhost' ? 'http://localhost:5000/api' : '/api'",
      "'/api'"
    );

    // Unification de toutes les URLs API
    s = s.replaceAll(
      'http://localhost:5000/api',
      '/api'
    );

    // Vérification de sécurité
    if (/localhost:5000|kastler\.ma\/api|\/api\/api\//.test(s)) {
      throw Error('Check ' + f);
    }
  }

  if (s !== old) {
    changes.set(f, s);
  }
}

console.log('Files scanned:', files.length);
console.log('Files changed:', changes.size);
console.log('Backend port:', port);

// Application uniquement avec la commande apply
if (process.argv[3] === 'apply' && changes.size) {

  // Sauvegarde automatique
  fs.mkdirSync(backup);

  for (const f of changes.keys()) {

    const b = path.join(backup, f);

    fs.mkdirSync(path.dirname(b), {
      recursive: true
    });

    fs.copyFileSync(f, b);
  }

  console.log('Backup created successfully');

  // Application des modifications
  for (const [f, s] of changes) {
    fs.writeFileSync(f, s);
    console.log('Updated:', f);
  }

  console.log('API URLs unified successfully');
}