const fs = require('fs');

const f = 'frontend/src/Diagnostics.js';

let s = fs.readFileSync(f, 'utf8');

const marker = 'export default function Diagnostics()';

if (
  !s.includes(marker) ||
  s.includes('diag-layout')
) {
  throw Error('Verifier Diagnostics.js');
}

// Ajouter les composants existants

s = `
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import { clearAppCache } from './utils/clearCache';
import { Navigate } from 'react-router-dom';
` + s.replace(marker, `

export default function Diagnostics() {

  if (!localStorage.getItem('token')) {
    return <Navigate to="/login" replace />;
  }

  if (localStorage.getItem('role') !== 'admin') {
    return (
      <p>Accès réservé aux administrateurs.</p>
    );
  }

  // Déconnexion

  async function logout() {

    localStorage.removeItem('token');
    localStorage.removeItem('role');

    sessionStorage.clear();

    await clearAppCache();

    window.location.replace('/login');
  }

  return (

    <div className="diag-layout">

      <style>{\`

        .diag-layout {
          min-height: 100vh;
          background: #f5f7fc;
        }

        .diag-layout .sidebar-toggle {
          top: 9px;
        }

        .diag-panel {
          min-width: 0;
          transition: margin-left .25s;
        }

        .diag-panel > header {
          min-height: 66px;
          box-sizing: border-box;
        }

        .diag-panel main {
          box-sizing: border-box;
          min-width: 0;
        }

        .diag-panel form {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .diag-panel form > * {
          min-width: 0;
          box-sizing: border-box;
        }

        .diag-panel table {
          border-collapse: collapse;
          width: 100%;
        }

        .diag-panel th {
          padding: 15px;
          background: #eef2ff;
          color: #3730a3;
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
        }

        .diag-panel td {
          padding: 14px;
          border-bottom: 1px solid #e5e7eb;
          font-size: 13px;
          vertical-align: middle;
        }

        .diag-panel tbody tr:hover {
          background: #f8fafc;
        }

        .diag-panel input:focus,
        .diag-panel select:focus {
          outline: none;
          border-color: #2563eb !important;
          box-shadow: 0 0 0 3px #dbeafe;
        }

        .diag-panel button:disabled {
          opacity: 0.45;
          cursor: not-allowed !important;
        }

        @media (min-width: 769px) {

          .diag-layout:has(.sidebar.show) > .diag-panel {
            margin-left: var(--sidebar-width, 280px);
          }

        }

        @media (max-width: 768px) {

          .diag-panel {
            margin-left: 0 !important;
            width: 100%;
          }

          .diag-panel main {
            padding: 16px !important;
          }

          .diag-panel main h1 {
            font-size: 23px;
          }

          .diag-panel form > * {
            width: 100%;
            margin: 0 !important;
            font-size: 16px;
          }

          .diag-panel th,
          .diag-panel td {
            padding: 10px;
            font-size: 12px;
          }

        }

      \`}</style>

      {/* Sidebar originale */}

      <Sidebar onLogout={logout} />

      <div className="diag-panel">

        {/* Header original avec notifications */}

        <Header />

        {/* Contenu de diagnostic */}

        <DiagnosticContent />

      </div>

    </div>

  );
}

function DiagnosticContent()
`);

// Vérifier la syntaxe React

require(
  './frontend/node_modules/@babel/parser'
).parse(s, {
  sourceType: 'module',
  plugins: ['jsx']
});

// Sauvegarde automatique

fs.copyFileSync(
  f,
  'Diagnostics.before-sidebar.bak',
  fs.constants.COPYFILE_EXCL
);

// Application

fs.writeFileSync(f, s);

console.log('Sidebar added successfully');
console.log('Header added successfully');
console.log('Responsive design updated');
console.log('Backup created successfully');