const fs = require('fs');

const file = 'frontend/src/pages/BadgeV1.js';
const backup = file + '.design.bak';

if (process.argv[2] === 'rollback') {
  fs.copyFileSync(backup, file);
  console.log('Original design restored');
  process.exit();
}

if (!fs.existsSync(file)) {
  throw Error('BadgeV1.js not found');
}

const original = fs.readFileSync(file, 'utf8');

let source = original;

function replace(search, replacement) {
  const result = source.replace(search, replacement);

  if (result === source) {
    throw Error('Version incompatible: ' + search);
  }

  source = result;
}

// Supprimer uniquement les anciens styles.

replace(/<style>[\s\S]*?<\/style>/, '');

// En-tête personnalisé.

replace(
  /<main>\s*<section>/,
  `<main className={publicView ? 'ak public' : 'ak staff'}>

    <div className="akTop">

      <img
        src="/images/alfredkastler-removebg-preview.png"
        alt="Alfred Kastler"
      />

      <div>
        <small>ALFRED KASTLER</small>

        <h1>
          {publicView
            ? 'Carte élève'
            : 'Paiements par badge'}
        </h1>
      </div>

    </div>

    <section>`
);

// Zone de recherche.

replace(
  /<h2>Paiements par badge<\/h2>/,
  `<h2>Identifier un élève</h2>

   <p>
     Scannez la carte ou saisissez le code Massar.
   </p>`
);

// Statut des mois.

replace(
  /<article key=\{x.mois\}>/,
  '<article key={x.mois} data-state={x.statut}>'
);

// Présentation des montants.

replace(
  /<span>\s*Dû[\s\S]*?<\/span>/,
  `<div className="akCash">

    <div>
      Mensualité
      <strong>{dh(d.du)}</strong>
    </div>

    <div>
      Versé
      <strong>{dh(x.paye)}</strong>
    </div>

    <div>
      Reste
      <strong>{dh(x.reste)}</strong>
    </div>

  </div>`
);

// Progression réservée au personnel.

replace(
  /<details open=\{!publicView\}>/,
  `{!publicView && !d.erreur && (

    <p className="akCount">

      {d.mois.filter(
        m => m.statut === 'Payé'
      ).length}

      {' / '}

      {d.mois.length} mois réglés

    </p>

  )}

  <details open>`
);

// Nouveau design.

replace(
  /<div className="badgeV">/,
  `$&

  <style>{\`

  .badgeV {
    min-height: 100vh;
    background: #f4f6fb;
  }

  .badgeV .ak {
    padding: 74px 16px 48px;
    color: #17233d;
    font: 15px/1.5 system-ui, sans-serif;
  }

  .ak * {
    box-sizing: border-box;
  }

  .ak.public {
    max-width: 560px;
    margin: auto;
    padding: 24px 12px;
  }

  .ak .akTop,
  .ak > section {
    max-width: 1150px;
    margin: auto;
    padding: clamp(14px, 3vw, 28px);
  }

  .ak .akTop {
    display: flex;
    gap: 16px;
    align-items: center;
    background: linear-gradient(
      120deg,
      #4338ca,
      #7c3aed
    );
    border-radius: 22px 22px 0 0;
    color: white;
  }

  .ak.public .akTop {
    background: linear-gradient(
      120deg,
      #a71438,
      #dc2649
    );
  }

  .ak .akTop img,
  .ak > section > img {
    width: 62px;
    height: 62px;
    object-fit: contain;
    background: white;
    border-radius: 15px;
  }

  .ak .akTop small {
    letter-spacing: 2px;
    font-weight: 700;
    font-size: 11px;
  }

  .ak .akTop h1 {
    color: white;
    font-size: clamp(20px, 3vw, 29px);
    margin: 0;
    line-height: 1.2;
  }

  .ak > section {
    background: white;
    border-radius: 0 0 22px 22px;
    box-shadow: 0 12px 32px #2438610d;
    overflow-wrap: anywhere;
  }

  .ak h2 {
    margin: 4px 0;
    font-size: 20px;
    color: #17233d;
    font-weight: 750;
  }

  .ak p {
    margin: 6px 0 14px;
    color: #52627a;
  }

  .ak [role=alert]:not(:empty) {
    background: #fff1f2;
    color: #991b1b;
    padding: 12px;
    border-radius: 10px;
    border: 1px solid #fecdd3;
  }

  .ak fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
    border: 0;
    padding: 8px 0 20px;
    margin: 0 0 16px;
    border-bottom: 1px solid #e2e8f0;
  }

  .ak button,
  .ak input {
    font: inherit;
    font-size: 16px;
    border: 1px solid #dbe2ee;
    border-radius: 11px;
    min-height: 44px;
    padding: 9px 13px;
    max-width: 100%;
    min-width: 0;
    transition: 0.2s;
  }

  .ak input {
    flex: 1 1 160px;
    background: #f8fafc;
    color: #16233b;
  }

  .ak input:focus {
    outline: none;
    border-color: #6366f1;
    box-shadow: 0 0 0 4px #6366f120;
  }

  .ak button {
    cursor: pointer;
    background: #4338ca;
    color: white;
    font-weight: 600;
    border: 0;
  }

  .ak button:disabled {
    opacity: 0.48;
    cursor: default;
  }

  .ak button:not(:disabled):hover {
    filter: brightness(0.9);
  }

  .ak button:focus-visible {
    outline: 3px solid #818cf8;
    outline-offset: 3px;
  }

  .ak button:nth-child(2)[type=button],
  .ak article form button:last-child {
    background: #eef2ff;
    color: #3730a3;
  }

  .ak #badge-camera {
    max-width: 390px;
    margin: auto;
    border-radius: 14px;
    overflow: hidden;
  }

  .ak #badge-camera video {
    width: 100%;
  }

  .ak > section > img {
    float: left;
    object-fit: cover;
    margin-right: 14px;
    border: 2px solid #e2e8f0;
  }

  .ak .akCount {
    color: #4338ca;
    font-weight: 700;
  }

  .ak details {
    clear: both;
    padding-top: 14px;
  }

  .ak summary {
    cursor: pointer;
    font-weight: 700;
    background: #eef2ff;
    padding: 14px;
    border-radius: 12px;
    color: #3730a3;
  }

  .ak.public summary {
    background: #fff1f2;
    color: #9f1239;
  }

  .ak article {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 12px;
    align-items: center;
    padding: 16px 4px;
    border-bottom: 1px solid #e7ebf2;
  }

  .ak article:last-child {
    border-bottom: 0;
  }

  .ak article > strong {
    text-transform: capitalize;
  }

  .ak article > b {
    padding: 5px 10px;
    border-radius: 20px;
    background: #fff5df;
    font-size: 13px;
    white-space: nowrap;
  }

  .ak article[data-state="Payé"] > b {
    background: #dcfce7;
  }

  .ak .akCash,
  .ak .akCash + div {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    grid-column: 1/-1;
  }

  .ak .akCash {
    color: #64748b;
    font-size: 12px;
  }

  .ak .akCash strong {
    display: block;
    color: #17233d;
    font-size: 14px;
  }

  .ak .akCash > div:nth-child(2) strong {
    color: #15803d;
  }

  .ak .akCash > div:nth-child(3) strong {
    color: #b45309;
  }

  .ak .akCash + div button {
    padding: 8px 3px;
    font-size: 13px;
  }

  .ak .akCash + div button:first-child {
    background: #087750;
  }

  .ak .akCash + div button:nth-child(2) {
    background: #a34b06;
  }

  .ak .akCash + div button:nth-child(3) {
    background: #2563eb;
  }

  .ak article form {
    grid-column: 1/-1;
    background: #f5f7ff;
    padding: 14px;
    border-radius: 14px;
    border: 1px solid #e0e7ff;
  }

  .ak article form :is(input, button) {
    margin: 5px;
    max-width: calc(100% - 10px);
  }

  .ak article form label {
    font-weight: 600;
  }

  @media (min-width: 769px) {

    .badgeV:has(.sidebar.show) .ak.staff {
      margin-left: 280px;
    }

  }

  @media (min-width: 1280px) {

    .ak.staff article {
      grid-template-columns:
        135px 112px 1fr 235px;
    }

    .ak.staff .akCash,
    .ak.staff .akCash + div {
      grid-column: auto;
    }

  }

  @media (max-width: 560px) {

    .ak fieldset > * {
      flex: 1 1 40%;
    }

    .ak fieldset input {
      flex-basis: 100%;
    }

    .ak .akCash strong {
      font-size: 12px;
    }

    .ak > section {
      padding: 14px;
    }

    .ak .akTop {
      padding: 18px 14px;
    }

    .ak .akTop img {
      width: 52px;
      height: 52px;
    }

    .ak.staff article {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 12px;
      margin-top: 12px;
    }

    .ak article form input {
      width: calc(100% - 10px);
    }

    .ak article > strong {
      font-size: 14px;
    }

    .ak article > b {
      font-size: 12px;
    }

  }

  \`}</style>`
);

// Vérifier la syntaxe JSX.

const parser = require(
  require.resolve('@babel/parser', {
    paths: [process.cwd() + '/frontend']
  })
);

parser.parse(source, {
  sourceType: 'module',
  plugins: ['jsx']
});

console.log('BadgeV1 compatible');
console.log('React syntax OK');
console.log('Admin design ready');
console.log('Student design ready');
console.log('Mobile design ready');

if (process.argv[2] === 'apply') {

  fs.writeFileSync(backup, original, {
    flag: 'wx'
  });

  fs.writeFileSync(file, source, 'utf8');

  console.log('Backup created successfully');
  console.log('Design applied successfully');

} else {

  console.log('Ready - no files modified');
}