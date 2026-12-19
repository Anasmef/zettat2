const fs = require('fs');
const path = require('path');

const base = 'frontend/src/pages/';

const payment = base + 'BadgeV1.js';

const generator =
  base + 'BadgeGeneratorModern.js';

const folder = base + 'payments/';

const backup = 'backup-organize-payment/';

const files = {};

const read = file =>
  fs.readFileSync(file, 'utf8');

// =======================================
// ROLLBACK
// =======================================

if (process.argv[2] === 'rollback') {

  for (const file of [payment, generator]) {

    if (!fs.existsSync(backup + file)) {
      throw Error(
        'Backup missing: ' + file
      );
    }
  }

  for (const file of [payment, generator]) {

    fs.copyFileSync(
      backup + file,
      file
    );

    console.log('Restored:', file);
  }

  console.log('Original structure restored');

  process.exit();
}

// =======================================
// READ FILES
// =======================================

let a = read(payment);

let b = read(generator);

if (a.includes('./payments/PaymentGrid')) {
  throw Error('Already organized');
}

if (!a.includes('function Grid(')) {
  throw Error('Payment grid not found');
}

if (!a.includes('function excel(')) {
  throw Error('Excel function not found');
}

console.log('Payment page found');
console.log('Badge generator found');

// =======================================
// 1. EXTRACT CSS
// =======================================

let css = '';

a = a.replace(

  /<style>\s*\{\s*([`'"])([\s\S]*?)\1\s*\}\s*<\/style>/g,

  (_, quote, content) => {

    if (content.includes('${')) {
      throw Error(
        'Dynamic style found - stopped'
      );
    }

    css += content + '\n\n';

    return '';
  }

);

if (!css.trim()) {
  throw Error('CSS extraction failed');
}

if (a.includes('<style>')) {
  throw Error('Unknown style structure');
}

files[folder + 'payments.css'] = css;

console.log('CSS extracted');

// =======================================
// 2. SPLIT API
// =======================================

const start = a.indexOf('const dh');

const end = a.indexOf(
  'export default function BadgeV1'
);

const gridStart = a.indexOf(
  'function Grid('
);

if (
  start < 0 ||
  end <= start ||
  gridStart <= end
) {
  throw Error('Payment structure incompatible');
}

const api = a.slice(start, end) +
  '\nexport { api, dh };\n';

files[folder + 'paymentApi.js'] = api;

console.log('API extracted');

// =======================================
// 3. SPLIT TABLE
// =======================================

let grid = a.slice(gridStart);

const excelStart =
  grid.indexOf('async function excel(');

const menuStart =
  grid.indexOf('const menu', excelStart);

if (
  excelStart < 0 ||
  menuStart <= excelStart
) {
  throw Error('Excel structure incompatible');
}

// =======================================
// 4. SPLIT EXCEL
// =======================================

const excel = grid

  .slice(excelStart, menuStart)

  .replace(

    /async function excel\(\)/,

    `export default async function exportExcel({
      rows,
      months,
      state,
      total,
      list,
      E
    })`

  );

files[folder + 'exportExcel.js'] = excel;

grid =

  grid.slice(0, excelStart) +

  `
  const excel = () => exportExcel({

    rows,
    months,
    state,
    total,
    list,
    E

  });

  ` +

  grid.slice(menuStart);

console.log('Excel extracted');

// =======================================
// 5. PAGINATION 50
// =======================================

let paginationChanges = 0;

grid = grid.replace(

  /([*+/]\s*)(25|19)\b/g,

  (_, operator) => {

    paginationChanges++;

    return operator + '50';
  }

);

if (paginationChanges === 0 &&
    !/rows\.length\s*\/\s*50/.test(grid)) {

  throw Error('Pagination not found');
}

grid = `

import React, {
  useState,
  useEffect
} from 'react';

import {
  api,
  dh
} from './paymentApi';

import exportExcel from './exportExcel';

export default ` + grid;

files[folder + 'PaymentGrid.js'] = grid;

console.log('Payment grid extracted');
console.log('Pagination: 50 students');

// =======================================
// 6. MAIN PAYMENT PAGE
// =======================================

a =

  a.slice(0, start) +

  a.slice(end, gridStart);

a = `

import Header from '../components/Header';

import Grid from './payments/PaymentGrid';

import {
  api,
  dh
} from './payments/paymentApi';

import './payments/payments.css';

import './payments/dashboardBlue.css';

` + a;

const previousPayment = a;

a = a.replace(

  /<main\s+className=\{publicView/,

  `{!publicView && <Header />}

  <main className={publicView`

);

if (previousPayment === a) {
  throw Error('Payment header not found');
}

// Ajouter une classe dédiée à la page.

if (!a.includes('cleanPay')) {

  a = a.replace(

    '<div className="badgeV">',

    '<div className={publicView ? "badgeV" : "badgeV cleanPay"}>'

  );
}

files[payment] = a;

console.log('Payment main page ready');

// =======================================
// 7. GENERATEUR DE BADGES
// =======================================

b = `

import Header from '../components/Header';

import './payments/dashboardBlue.css';

` + b;

const originalGenerator = b;

b = b.replace(

  /<div className="badge-container">\s*<Sidebar\s*\/>\s*<div className="badge-main-content">\s*<div className="badge-header no-print">/,

  `
  <div className="badge-container bluePVC">

    <Sidebar onLogout={handleLogout} />

    <Header />

    <div className="badge-main-content">

      <div className="badge-header no-print">`

);

if (b === originalGenerator) {

  throw Error(
    'Badge generator header incompatible'
  );
}

console.log('Generator sidebar ready');

// =======================================
// 8. GENERATOR PAGINATION
// =======================================

if (!b.includes('const handleSelectAll =')) {
  throw Error('Selection function missing');
}

b = b.replace(

  'const handleSelectAll =',

  `
  const [pg, setPg] = useState(0);

  useEffect(() => {

    setPg(0);

  }, [recherche, filtreNiveau]);

  const pages = Math.max(

    1,

    Math.ceil(
      etudiantsFiltres.length / 50
    )

  );

  const current = Math.min(
    pg,
    pages - 1
  );

  const handleSelectAll =`

);

if (!b.includes(
  '{etudiantsFiltres.map(etudiant => ('
)) {
  throw Error('Badge list incompatible');
}

b = b.replace(

  '{etudiantsFiltres.map(etudiant => (',

  '{etudiantsFiltres.map((etudiant, index) => ('

);

if (!b.includes('className="card-wrapper"')) {
  throw Error('Badge wrapper missing');
}

b = b.replace(

  'className="card-wrapper"',

  `
  className="card-wrapper"

  hidden={
    Math.floor(index / 50) !== current &&
    downloadingId !== etudiant._id
  }`

);

if (!b.includes(
  '<div className="screen-grid no-print">'
)) {
  throw Error('Badge screen grid missing');
}

b = b.replace(

  '<div className="screen-grid no-print">',

  `
  <div className="pvcPages no-print">

    <span className="pvcCount">

      {etudiantsFiltres.length} élèves

    </span>

    <div className="pvcNavigation">

      <button

        disabled={!current}

        onClick={() =>
          setPg(current - 1)
        }

      >

        Précédent

      </button>

      <span>

        {current + 1} / {pages}

      </span>

      <button

        disabled={
          current >= pages - 1
        }

        onClick={() =>
          setPg(current + 1)
        }

      >

        Suivant

      </button>

    </div>

  </div>

  $&`

);

// Enlever uniquement les emojis du titre et de la recherche.

b = b.replace(
  '🎓 Cartes Étudiants PVC',
  'Cartes Étudiants PVC'
);

b = b.replace(
  '🔍 Rechercher par nom ou code Massar...',
  'Rechercher par nom ou code Massar...'
);

files[generator] = b;

console.log('Generator pagination ready');

// =======================================
// 9. DASHBOARD DESIGN
// =======================================

files[folder + 'dashboardBlue.css'] = `

/* =====================================
   ALFRED KASTLER
   ADMINISTRATION
===================================== */

@media screen {

  .badgeV.cleanPay,
  .badge-container.bluePVC {

    background:
      linear-gradient(
        135deg,
        #EBF8FF 0%,
        #E0F2FE 100%
      ) !important;

    min-height: 100vh;
    width: 100%;
    margin: 0;
    padding: 0;
    box-sizing: border-box;

  }

  .cleanPay > header,
  .bluePVC > header {

    min-height: 68px;
    box-sizing: border-box;
    padding-left: 85px !important;

  }

  .cleanPay .sidebar-toggle,
  .bluePVC .sidebar-toggle {

    top: 10px !important;

  }

  /* =====================================
     MAIN LAYOUT
  ===================================== */

  .badgeV.cleanPay .ak.staff,
  .bluePVC .badge-main-content {

    width: auto !important;
    max-width: none !important;

    min-width: 0;

    margin: 0 !important;

    padding: 30px 50px !important;

    background: transparent !important;

    box-sizing: border-box;

    transition: margin-left .25s ease;

  }

  @media(min-width: 769px) {

    .badgeV.cleanPay:has(.sidebar.show)
    .ak.staff,

    .bluePVC:has(.sidebar.show)
    .badge-main-content {

      margin-left:
        var(--sidebar-width, 280px) !important;

    }

  }

  /* =====================================
     PAYMENT PAGE
  ===================================== */

  .badgeV.cleanPay .ak .akTop {

    background: white !important;

    color: #1e293b !important;

    padding: 23px 26px !important;

    max-width: none !important;

    border-radius: 16px 16px 0 0 !important;

    border-top: 3px solid #4f46e5;

    border-bottom: 1px solid #e8eef5;

  }

  .badgeV.cleanPay .ak .akTop h1 {

    margin: 0;

    font-size: 23px;

    font-weight: 700;

    color: #1e293b !important;

  }

  .badgeV.cleanPay .ak > section {

    max-width: none !important;

    background: white !important;

    padding: 25px !important;

    border-radius: 0 0 16px 16px !important;

    box-shadow:
      0 8px 20px rgba(15, 23, 42, .09)
      !important;

  }

  .badgeV.cleanPay .ak h2 {

    font-size: 18px;

    font-weight: 650;

    color: #1e293b;

  }

  .badgeV.cleanPay .ak p {

    color: #64748b;

    line-height: 1.6;

  }

  .badgeV.cleanPay .ak p[role=alert]:not(:empty) {

    color: #991b1b;

  }

  /* CAMERA */

  .badgeV.cleanPay #badge-camera {

    width: 100%;

    max-width: 310px !important;

    margin: 14px auto;

    overflow: hidden;

    border-radius: 14px;

  }

  .badgeV.cleanPay #badge-camera video {

    width: 100% !important;

    max-height: 260px;

    object-fit: contain;

    border-radius: 14px;

  }

  .badgeV.cleanPay .ak fieldset {

    display: flex;

    align-items: center;

    gap: 10px;

    flex-wrap: wrap;

    padding: 12px 0 20px;

    border-bottom: 1px solid #e2e8f0;

  }

  /* INPUT */

  .badgeV.cleanPay .ak input,

  .badgeV.cleanPay .ak select,

  .bluePVC .badge-toolbar input,

  .bluePVC .badge-toolbar select {

    background: #ffffff !important;

    color: #334155 !important;

    font-size: 15px;

    min-height: 44px;

    border: 1px solid #dbe4f0 !important;

    border-radius: 10px !important;

    padding: 10px 13px !important;

    box-sizing: border-box;

    outline: none;

    min-width: 0;

    max-width: 100%;

    transition: .2s ease;

  }

  .badgeV.cleanPay .ak input:focus,

  .badgeV.cleanPay .ak select:focus,

  .bluePVC .badge-toolbar input:focus,

  .bluePVC .badge-toolbar select:focus {

    border-color: #6366f1 !important;

    box-shadow:
      0 0 0 3px rgba(99,102,241,.12)
      !important;

  }

  /* BUTTONS */

  .badgeV.cleanPay .ak fieldset button,

  .badgeV.cleanPay .gridFilters button,

  .bluePVC .badge-toolbar button,

  .bluePVC .pvcPages button {

    display: inline-flex;

    align-items: center;

    justify-content: center;

    gap: 7px;

    min-height: 43px;

    width: auto;

    padding: 10px 17px;

    border-radius: 10px;

    border: 1px solid #dbe4f0;

    background: white;

    color: #334155;

    font-size: 14px;

    font-weight: 600;

    cursor: pointer;

    transition: .2s ease;

    box-shadow: none;

  }

  .badgeV.cleanPay .ak fieldset
  button:first-child,

  .badgeV.cleanPay .ak fieldset
  button:last-child,

  .badgeV.cleanPay .gridFilters
  .excelButton,

  .bluePVC .badge-toolbar .btn-print,

  .bluePVC .badge-toolbar .btn-select {

    background: #4f46e5 !important;

    color: white !important;

    border-color: #4f46e5 !important;

  }

  .bluePVC .badge-toolbar
  button:not(:disabled):hover,

  .bluePVC .pvcPages
  button:not(:disabled):hover,

  .badgeV.cleanPay .ak fieldset
  button:not(:disabled):hover {

    filter: brightness(.95);

    transform: translateY(-1px);

  }

  .bluePVC button:disabled {

    opacity: .5;

    cursor: default;

  }

  /* =====================================
     PAYMENT TABLE
  ===================================== */

  .badgeV.cleanPay .akGrid {

    margin-top: 24px;

    border-top: 1px solid #e2e8f0;

    padding-top: 22px;

  }

  .badgeV.cleanPay .akGrid
  .gridFilters {

    display: flex;

    gap: 10px;

    flex-wrap: wrap;

    margin: 18px 0;

  }

  .badgeV.cleanPay .akGrid
  .sheet {

    border-radius: 12px !important;

    border: 1px solid #e2e8f0;

    overflow: auto;

    background: white;

  }

  .badgeV.cleanPay .akGrid
  .sheet th {

    background: #f1f5ff !important;

    color: #334155 !important;

    font-weight: 650;

    padding: 15px 10px;

    font-size: 13px;

  }

  .badgeV.cleanPay .akGrid
  .sheet td {

    font-size: 13px;

    padding: 9px;

  }

  .badgeV.cleanPay .akGrid
  .sheet tr:hover td {

    background: #f8fbff;

  }

  .badgeV.cleanPay .ak summary {

    background: #f4f7ff !important;

    color: #334155 !important;

    border: 1px solid #e2e8f0;

    border-radius: 10px;

    padding: 14px;

  }

  /* =====================================
     BADGE GENERATOR PAGE
  ===================================== */

  .bluePVC .badge-header {

    background: white;

    padding: 23px 26px;

    border-radius: 16px 16px 0 0;

    border-top: 3px solid #4f46e5;

    border-bottom: 1px solid #edf1f7;

    margin: 0;

  }

  .bluePVC .badge-header
  .header-content {

    display: flex;

    justify-content: space-between;

    align-items: center;

    flex-wrap: wrap;

    gap: 12px;

  }

  .bluePVC .badge-title {

    margin: 0;

    color: #1e293b;

    font-size: 23px;

    font-weight: 700;

  }

  .bluePVC .badge-subtitle {

    margin: 0;

    color: #64748b;

    font-size: 14px;

  }

  .bluePVC .badge-toolbar {

    padding: 20px 26px;

    background: white;

    border-radius: 0 0 16px 16px;

    box-shadow:
      0 8px 20px rgba(15,23,42,.09);

    margin-bottom: 24px;

  }

  .bluePVC .toolbar-content {

    display: flex;

    flex-direction: column;

    gap: 16px;

  }

  .bluePVC .filtres-row {

    display: grid;

    grid-template-columns:

      minmax(200px, 2fr)

      minmax(150px, 1fr)

      minmax(150px, 1fr);

    gap: 12px;

  }

  .bluePVC .filtre-groupe {

    min-width: 0;

  }

  .bluePVC .filtre-groupe input,

  .bluePVC .filtre-groupe select {

    width: 100%;

  }

  .bluePVC .badge-toolbar .actions {

    display: flex;

    align-items: center;

    flex-wrap: wrap;

    gap: 10px;

    width: 100%;

  }

  /* PAGINATION */

  .bluePVC .pvcPages {

    display: flex;

    justify-content: space-between;

    align-items: center;

    flex-wrap: wrap;

    gap: 12px;

    margin: 0 0 18px;

  }

  .bluePVC .pvcCount {

    font-weight: 650;

    color: #334155;

  }

  .bluePVC .pvcNavigation {

    display: flex;

    align-items: center;

    gap: 12px;

    color: #334155;

    font-size: 14px;

    font-weight: 600;

  }

  /* ORGANISATION AUTOUR DES CARTES */

  .bluePVC .screen-grid {

    display: grid !important;

    grid-template-columns:
      repeat(auto-fit, minmax(min(100%, 365px), 1fr));

    align-items: start;

    gap: 20px;

    width: 100%;

  }

  .bluePVC .screen-grid >
  .card-wrapper {

    display: flex;

    flex-direction: column;

    align-items: center;

    background: white;

    border-radius: 16px;

    border: 1px solid #e5edf6;

    box-shadow:
      0 5px 16px rgba(15,23,42,.08);

    padding: 13px;

    min-width: 0;

    box-sizing: border-box;

    overflow-x: auto;

  }

  .bluePVC .screen-grid >
  .card-wrapper[hidden] {

    display: none !important;

  }

  .bluePVC .card-wrapper >
  .checkbox-container {

    display: flex;

    align-items: center;

    justify-content: space-between;

    width: 100%;

    padding-bottom: 10px;

    margin-bottom: 6px;

    border-bottom: 1px solid #edf1f7;

  }

  .bluePVC .checkbox-container
  .btn-download-single {

    display: flex;

    align-items: center;

    justify-content: center;

    width: 42px;

    height: 40px;

    color: #4f46e5;

    background: #eef2ff;

    border: 0;

    border-radius: 10px;

    cursor: pointer;

  }

  .bluePVC .checkbox-container
  .checkbox {

    display: flex;

    align-items: center;

    justify-content: center;

    width: 42px;

    height: 40px;

    cursor: pointer;

    background: transparent;

  }

  .bluePVC .empty-state {

    background: white;

    text-align: center;

    padding: 45px;

    border-radius: 16px;

  }

  /* =====================================
     TABLET
  ===================================== */

  @media(max-width: 1100px) {

    .badgeV.cleanPay .ak.staff,

    .bluePVC .badge-main-content {

      padding: 22px !important;

    }

    .bluePVC .filtres-row {

      grid-template-columns: 1fr 1fr;

    }

    .bluePVC .filtre-groupe:first-child {

      grid-column: 1/-1;

    }

  }

  /* =====================================
     MOBILE
  ===================================== */

  @media(max-width: 768px) {

    .badgeV.cleanPay .ak.staff,

    .bluePVC .badge-main-content {

      margin-left: 0 !important;

      width: 100% !important;

      padding: 16px 10px !important;

    }

    .cleanPay > header,

    .bluePVC > header {

      min-height: 68px;

    }

    .badgeV.cleanPay .ak .akTop,

    .bluePVC .badge-header {

      padding: 17px 15px !important;

    }

    .bluePVC .badge-title,

    .badgeV.cleanPay .ak .akTop h1 {

      font-size: 19px;

    }

    .bluePVC .badge-toolbar,

    .badgeV.cleanPay .ak > section {

      padding: 15px !important;

    }

    .bluePVC .badge-subtitle {

      font-size: 12px;

      line-height: 1.6;

    }

    .bluePVC .filtres-row {

      grid-template-columns: 1fr;

    }

    .bluePVC .badge-toolbar input,

    .bluePVC .badge-toolbar select,

    .badgeV.cleanPay .ak input,

    .badgeV.cleanPay .ak select {

      font-size: 16px !important;

      width: 100%;

    }

    .bluePVC .badge-toolbar
    .actions > button {

      flex: 1 1 45%;

      padding: 10px 8px;

      font-size: 13px;

    }

    .bluePVC .screen-grid {

      grid-template-columns: 1fr;

      gap: 16px;

    }

    .bluePVC .screen-grid >
    .card-wrapper {

      padding: 8px;

      align-items: center;

    }

    .bluePVC .pvcPages {

      justify-content: center;

    }

    .bluePVC .pvcNavigation {

      width: 100%;

      justify-content: space-between;

    }

    .badgeV.cleanPay .akGrid
    .gridFilters > * {

      flex: 1 1 44%;

    }

    .badgeV.cleanPay .akGrid
    .gridFilters input {

      flex-basis: 100%;

    }

    .badgeV.cleanPay #badge-camera {

      max-width: 280px !important;

    }

  }

  @media(max-width: 380px) {

    .bluePVC .screen-grid >
    .card-wrapper {

      align-items: flex-start;

    }

    .bluePVC .pvcNavigation button {

      padding: 9px;

      font-size: 12px;

    }

  }

}
`;

// =======================================
// VALIDATION
// =======================================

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

for (const [file, content] of
  Object.entries(files)) {

  if (file.endsWith('.js')) {

    parser.parse(content, {

      sourceType: 'module',

      plugins: ['jsx']

    });

  }

  console.log(

    'OK:',

    file,

    '-',

    content.split('\n').length,

    'lines'

  );

}

console.log(
  'All structure checks passed'
);

// =======================================
// APPLY
// =======================================

if (process.argv[2] === 'apply') {

  if (fs.existsSync(backup)) {
    throw Error('Backup already exists');
  }

  for (const file of Object.keys(files)) {

    if (
      file !== payment &&
      file !== generator &&
      fs.existsSync(file)
    ) {

      throw Error(
        'Existing file protected: ' + file
      );

    }
  }

  for (const file of [
    payment,
    generator
  ]) {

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

  fs.mkdirSync(folder, {
    recursive: true
  });

  for (const [file, content] of
    Object.entries(files)) {

    fs.writeFileSync(
      file,
      content,
      'utf8'
    );

    console.log('Updated:', file);

  }

  console.log(
    'Organization applied successfully'
  );

} else {

  console.log(
    'Ready - no files modified'
  );

}