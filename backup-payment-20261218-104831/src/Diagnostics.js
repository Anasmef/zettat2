
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import { clearAppCache } from './utils/clearCache';
import { Navigate } from 'react-router-dom';


import React, { useState } from 'react';

const report = (function monitor() {

  const send = window.fetch.bind(window);

  const mode = () =>
    navigator.standalone ||
    window.matchMedia?.(
      '(display-mode: standalone)'
    ).matches
      ? 'pwa'
      : 'web';

  let last = 0;
  let timer;
  let pending = false;

  // Affichage du message utilisateur

  function show(text) {

    let box = document.getElementById(
      'diag-alert'
    );

    if (!box) {

      box = document.createElement('div');

      box.id = 'diag-alert';

      box.setAttribute('role', 'alert');

      box.style.cssText =
        'position:fixed;' +
        'bottom:24px;' +
        'left:5%;' +
        'max-width:88%;' +
        'padding:14px;' +
        'background:#802039;' +
        'color:white;' +
        'border-radius:12px;' +
        'z-index:2147483647;' +
        'overflow-wrap:anywhere;';

      document.body.append(box);
    }

    box.textContent = text;

    box.onclick = () => box.remove();

    clearTimeout(timer);

    timer = setTimeout(
      () => box.remove(),
      12000
    );
  }

  // Envoi d'une erreur frontend

  function report(code) {

    if (Date.now() - last < 2500) return;

    last = Date.now();

    const msg =
      code.startsWith('NET')
        ? 'Connexion interrompue. Réessayez.'
        : code === 'PWA-001'
          ? 'Stockage indisponible.'
          : 'Erreur dans la page.';

    show(msg + ' ' + code);

    if (!navigator.onLine) {
      pending = true;
      return;
    }

    send('/api/diagnostic/client', {

      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
        'X-App-Mode': mode()
      },

      body: JSON.stringify({ code })

    })
      .then(r => r.ok ? r.json() : null)
      .then(d => {

        if (d?.ref) {
          show(
            msg + ' ' + code +
            ' · ' + d.ref
          );
        }

      })
      .catch(() => {});
  }

  window.addEventListener('online', () => {

    if (pending) {
      pending = false;
      last = 0;
      report('NET-001');
    }
  });

  window.addEventListener('error', e => {

    report(
      e.error?.name === 'SecurityError'
        ? 'PWA-001'
        : 'UI-001'
    );
  });

  window.addEventListener(
    'unhandledrejection',
    e => {

      if (e.reason?.name !== 'AbortError') {
        report('UI-002');
      }
    }
  );

  function api(input) {

    try {

      const u = new URL(
        input?.url || input,
        window.location.href
      );

      return (
        u.origin === window.location.origin &&
        u.pathname.startsWith('/api/') &&
        !u.pathname.startsWith(
          '/api/diagnostic'
        )
      );

    } catch {
      return false;
    }
  }

  // =========================================
  // MESSAGES HTTP
  // =========================================

  function alertHttp(status, ref) {

    const message = {

      400: 'Vérifiez les champs',

      401:
        'Vérifiez vos identifiants ou reconnectez-vous',

      403:
        'Accès refusé ou session expirée',

      404:
        'Ressource introuvable',

      413:
        'Fichier trop volumineux',

      429:
        'Réessayez plus tard',

      503:
        'Service temporairement indisponible'
    };

    if (status >= 400) {

      show(
        (message[status] || 'Échec de la requête') +
        ' (HTTP ' + status + ')' +
        (
          ref
            ? ' · Référence ' + ref
            : ''
        )
      );
    }
  }

  // =========================================
  // INTERCEPTION FETCH
  // =========================================

  window.fetch = async (input, init) => {

    if (!api(input)) {
      return send(input, init);
    }

    const headers = new Headers(
      init?.headers || input?.headers
    );

    headers.set('X-App-Mode', mode());

    try {

      const r = await send(input, {
        ...init,
        headers
      });

      alertHttp(
        r.status,
        r.headers.get('X-Request-Id')
      );

      return r;

    } catch (e) {

      if (e.name !== 'AbortError') {

        report(
          navigator.onLine
            ? 'NET-002'
            : 'NET-001'
        );
      }

      throw e;
    }
  };

  // =========================================
  // INTERCEPTION AXIOS / XHR
  // =========================================

  const proto = XMLHttpRequest.prototype;
  const open = proto.open;

  proto.open = function (
    method,
    url,
    ...args
  ) {

    const out = open.call(
      this,
      method,
      url,
      ...args
    );

    if (api(url)) {

      this.setRequestHeader(
        'X-App-Mode',
        mode()
      );

      this.addEventListener(

        'load',

        () => alertHttp(
          this.status,
          this.getResponseHeader('X-Request-Id')
        ),

        { once: true }
      );

      this.addEventListener(

        'error',

        () => report(
          navigator.onLine
            ? 'NET-002'
            : 'NET-001'
        ),

        { once: true }
      );

      this.addEventListener(

        'timeout',

        () => report('NET-003'),

        { once: true }
      );
    }

    return out;
  };

  return report;
})();

export class Boundary extends React.Component {

  state = {
    failed: false
  };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    report('UI-001');
  }

  render() {

    return this.state.failed ? (

      <main style={{padding:32}}>
        <h2>Erreur d'affichage</h2>

        <button
          onClick={() => window.location.reload()}
        >
          Recharger
        </button>

      </main>

    ) : this.props.children;
  }
}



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

      <style>{`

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

      `}</style>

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
 {

  const [data, set] = useState(null);
  const [err, error] = useState('');
  const [skip, page] = useState(0);

  const key = React.useRef();
  const q = React.useRef();
  const done = React.useRef();

  async function load(n, row) {

    error('');

    const headers = {

      Authorization:
        'Bearer ' + localStorage.getItem('token'),

      'X-Diag-Key': key.current.value,

      'Content-Type': 'application/json'
    };

    try {

      const base = '/api/diagnostic';

      if (row) {

        const r = await fetch(
          base + '/' + row.ref,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              done: !row.done
            })
          }
        );

        if (!r.ok) {
          throw Error(
            'Modification refusée ' + r.status
          );
        }
      }

      const r = await fetch(

        base + '?' + new URLSearchParams({

          q: q.current.value,
          done: done.current.value,
          skip: n

        }),

        {
          headers,
          cache: 'no-store'
        }
      );

      if (!r.ok) {
        throw Error(
          'Accès ou filtre refusé ' + r.status
        );
      }

      set(await r.json());

      page(n);

    } catch (e) {

      set(null);
      error(e.message);
    }
  }

  const inputStyle = {
    padding: 12,
    borderRadius: 8,
    border: '1px solid #d1d5db',
    margin: 5,
    maxWidth: '100%'
  };

  const buttonStyle = {
    padding: '12px 18px',
    borderRadius: 8,
    border: 'none',
    background: '#2563eb',
    color: 'white',
    cursor: 'pointer',
    margin: 5
  };

  return (

    <main style={{
      padding: 24,
      background: '#f5f7fc',
      minHeight: '100vh',
      color: '#14223d'
    }}>

      <a href="/admin">
        ← Administration
      </a>

      <h1>Centre de diagnostic</h1>

      <p>
        Suivi des erreurs et incidents de l'application
      </p>

      <form
        onSubmit={e => {
          e.preventDefault();
          load(0);
        }}
      >

        <input
          type="password"
          ref={key}
          placeholder="Clé de diagnostic"
          required
          autoComplete="off"
          style={inputStyle}
        />

        <input
          ref={q}
          placeholder="Référence, API, code, iOS…"
          maxLength={64}
          style={inputStyle}
        />

        <select
          ref={done}
          style={inputStyle}
        >

          <option value="">Tous</option>
          <option value="0">À traiter</option>
          <option value="1">Résolus</option>

        </select>

        <button style={buttonStyle}>
          Rechercher
        </button>

      </form>

      <p role="alert" style={{color:'#dc2626'}}>
        {err}
      </p>

      {data && (

        <>

          <h2>{data.total} événements</h2>

          <div style={{
            display:'flex',
            flexWrap:'wrap',
            gap:12,
            marginBottom:20
          }}>

            {data.top.map(t => (

              <div
                key={t._id}
                style={{
                  background:'white',
                  padding:18,
                  borderRadius:12,
                  borderLeft:'4px solid #2563eb'
                }}
              >
                <strong>{t._id}</strong>
                <div style={{fontSize:24}}>
                  {t.n}
                </div>
              </div>

            ))}

          </div>

          <div style={{
            overflowX:'auto',
            background:'white',
            borderRadius:12
          }}>

            <table style={{
              width:'100%',
              borderSpacing:12,
              textAlign:'left'
            }}>

              <thead>
                <tr>

                  {[
                    'Date',
                    'Référence',
                    'Erreur',
                    'Page / API',
                    'Rôle',
                    'Appareil',
                    'Durée',
                    'État'
                  ].map(h => (

                    <th key={h}>
                      {h}
                    </th>

                  ))}

                </tr>
              </thead>

              <tbody>

                {data.rows.map(r => (

                  <tr key={r.ref}>

                    <td>
                      {new Date(r.at)
                        .toLocaleString('fr-FR')}
                    </td>

                    <td>
                      <code>{r.ref}</code>
                    </td>

                    <td>
                      <strong style={{
                        color:'#dc2626'
                      }}>
                        {r.code}
                      </strong>

                      <div>{r.status}</div>
                      <div>{r.reason}</div>
                    </td>

                    <td>
                      <div>{r.page}</div>
                      <div>{r.method} {r.route}</div>
                    </td>

                    <td>{r.role}</td>

                    <td>
                      {r.device}
                      <br/>
                      {r.browser} {r.mode}
                    </td>

                    <td>
                      {r.ms != null
                        ? r.ms + ' ms'
                        : '—'}
                    </td>

                    <td>

                      <button
                        style={{
                          ...buttonStyle,
                          background:r.done
                            ? '#16a34a'
                            : '#d97706'
                        }}
                        onClick={() => load(skip,r)}
                      >
                        {r.done
                          ? 'Résolu · Rouvrir'
                          : 'À traiter · Résoudre'}
                      </button>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          <div style={{marginTop:20}}>

            <button
              style={buttonStyle}
              disabled={!skip}
              onClick={() => load(skip-30)}
            >
              Précédent
            </button>

            <button
              style={buttonStyle}
              disabled={skip+30 >= data.total}
              onClick={() => load(skip+30)}
            >
              Suivant
            </button>

          </div>

        </>

      )}

    </main>
  );
}

