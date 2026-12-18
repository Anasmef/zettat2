const fs = require('fs');

const a = 'backend/app-routes/login.js';
const b = 'frontend/src/pages/Login.js';

const read = f =>
  fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n');

let x = read(a);
let y = read(b);

function sub(s, from, to) {
  if (!s.includes(from)) {
    throw Error('Version incompatible: ' + from);
  }

  return s.replace(from, () => to);
}

// ====================================
// BACKEND - Correction email professeur
// ====================================

x = sub(
  x,
  'const professeur = await Professeur.findOne({ email: normalizedEmail });',
  `
      let professeur = await Professeur.findOne({
        email: normalizedEmail
      });

      if (!professeur && normalizedEmail) {

        const matches = await Professeur.find({
          $expr: {
            $eq: [
              {
                $toLower: {
                  $trim: {
                    input: '$email'
                  }
                }
              },
              {
                $literal: normalizedEmail
              }
            ]
          }
        }).limit(2);

        if (matches.length === 1) {
          professeur = matches[0];
        }

        if (matches.length > 1) {
          console.warn('PROF_EMAIL_DUPLICATE');
        }
      }
  `
);

// ====================================
// FRONTEND - Safari, iPhone, Android
// ====================================

y = sub(
  y,
  "  const [email, setEmail] = useState('');",
  ''
);

y = sub(
  y,
  "  const [motDePasse, setMotDePasse] = useState('');",
  ''
);

// Lecture directe depuis le formulaire

y = sub(
  y,
  'const handleLogin = async () => {',
  `
const handleLogin = async event => {

  event.preventDefault();

  if (isLoading) return;

  const fields = new FormData(event.currentTarget);

  const email = String(
    fields.get('email') || ''
  ).trim();

  const motDePasse = String(
    fields.get('motDePasse') || ''
  );
  `
);

// Création d'un vrai formulaire HTML

y = sub(
  y,
  '<div>\n              <div className="input-group">',
  '<form onSubmit={handleLogin} noValidate>\n              <div className="input-group">'
);

y = sub(
  y,
  '</div>\n\n            <div className="footer">',
  '</form>\n\n            <div className="footer">'
);

// Compatibilité remplissage automatique

y = sub(
  y,
  'type="email" autoComplete="email"',
  `name="email"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}`
);

y = sub(
  y,
  'autoComplete="current-password"',
  `name="motDePasse"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}`
);

// Bouton de connexion

y = sub(
  y,
  'onClick={handleLogin}',
  'type="submit"'
);

// Suppression des anciens événements

y = y.replace(
  /  const handleKeyPress = [\s\S]*?\n  };/,
  ''
);

y = y.replace(
  /^ +(?:value=\{(?:email|motDePasse)\}|onChange=\{.*set(?:Email|MotDePasse).*|onKeyPress=\{handleKeyPress\})\n/gm,
  ''
);

// ====================================
// Vérification syntaxique
// ====================================

const parse = require(
  './frontend/node_modules/@babel/parser'
).parse;

for (const s of [x, y]) {
  parse(s, {
    sourceType: 'unambiguous',
    plugins: ['jsx']
  });
}

if (/setEmail|setMotDePasse|handleKeyPress/.test(y)) {
  throw Error('Check Login.js');
}

// ====================================
// Sauvegarde et application
// ====================================

if (process.argv[2] === 'apply') {

  fs.mkdirSync('backup-login');

  fs.copyFileSync(
    a,
    'backup-login/server.bak'
  );

  fs.copyFileSync(
    b,
    'backup-login/client.bak'
  );

  fs.writeFileSync(a, x);
  fs.writeFileSync(b, y);

  console.log('Backup created successfully');
  console.log('Backend login updated');
  console.log('Frontend login updated');
  console.log('Applied successfully');

} else {

  console.log('Backend compatible');
  console.log('Frontend compatible');
  console.log('Ready');

}