
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import { clearAppCache } from './utils/clearCache';
import { Navigate } from 'react-router-dom';


import React, { useState } from 'react';
import { Activity, AlertTriangle, ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Search, ShieldCheck } from 'lucide-react';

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
          background: linear-gradient(135deg, #ebf8ff 0%, #e0f2fe 100%);
          color: #111827;
          font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Roboto', sans-serif;
        }

        .diag-layout .sidebar-toggle {
          top: 9px;
        }

        .diag-panel {
          min-width: 0;
          transition: margin-left .25s;
          min-height: 100vh;
        }

        .diag-panel > header {
          min-height: 66px;
          box-sizing: border-box;
        }

        .diag-panel main {
          box-sizing: border-box;
          min-width: 0;
        }

        .diag-content {
          max-width: 1280px;
          margin: 0 auto;
          padding: 32px 24px 48px !important;
          background: transparent !important;
        }

        .diag-hero {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 24px;
          margin-bottom: 24px;
        }

        .diag-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 12px;
          color: #2563eb;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.4px;
          text-transform: uppercase;
        }

        .diag-hero h1 {
          margin: 0;
          color: #111827;
          font-size: 1.875rem;
          font-weight: 700;
          line-height: 1.2;
        }

        .diag-hero p {
          margin: 10px 0 0;
          color: #6b7280;
          font-size: 14px;
        }

        .diag-admin-link {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          flex: 0 0 auto;
          padding: 11px 15px;
          border: 1px solid #dbeafe;
          border-radius: 8px;
          background: #fff;
          color: #1d4ed8;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 0 1px 2px rgba(0, 0, 0, .05);
          transition: background .18s ease, border-color .18s ease, transform .18s ease;
        }

        .diag-admin-link:hover {
          border-color: #93c5fd;
          background: #eff6ff;
          transform: translateY(-1px);
        }

        .diag-filter-panel {
          position: relative;
          overflow: hidden;
          padding: 24px;
          border: 1px solid #e5e7eb;
          border-radius: 16px;
          background: #fff;
          box-shadow: 0 10px 15px -3px rgba(0, 0, 0, .1), 0 4px 6px -2px rgba(0, 0, 0, .05);
        }

        .diag-filter-panel::before {
          position: absolute;
          top: 0;
          right: 0;
          left: 0;
          height: 3px;
          background: linear-gradient(90deg, #3b82f6 0%, #10b981 50%, #8b5cf6 100%);
          content: '';
        }

        .diag-filter-heading {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 0 0 14px;
          color: #111827;
          font-size: 13px;
          font-weight: 750;
        }

        .diag-filter-form {
          display: grid !important;
          grid-template-columns: minmax(180px, 1fr) minmax(220px, 1.4fr) minmax(150px, .7fr) auto;
          align-items: end;
          gap: 12px !important;
        }

        .diag-field {
          display: grid;
          gap: 6px;
          min-width: 0;
          color: #6b7280;
          font-size: 11px;
          font-weight: 750;
          letter-spacing: .45px;
          text-transform: uppercase;
        }

        .diag-field input,
        .diag-field select {
          width: 100%;
          height: 42px;
          padding: 0 12px !important;
          border: 1px solid #d1d5db !important;
          border-radius: 8px !important;
          background: #fff;
          color: #1f2937;
          font: 500 13px 'Inter', 'Segoe UI', sans-serif;
          box-sizing: border-box;
        }

        .diag-panel input:focus,
        .diag-panel select:focus {
          outline: none;
          border-color: #3b82f6 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, .15);
        }

        .diag-panel button:disabled {
          opacity: .45;
          cursor: not-allowed !important;
        }

        .diag-search-button,
        .diag-status-button,
        .diag-page-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 42px;
          padding: 0 16px !important;
          border: 0 !important;
          border-radius: 8px !important;
          background: linear-gradient(135deg, #3b82f6 0%, #6366f1 100%) !important;
          color: #fff;
          font: 700 13px 'Inter', 'Segoe UI', sans-serif;
          cursor: pointer;
          transition: background .18s ease, transform .18s ease;
        }

        .diag-search-button:hover,
        .diag-page-button:not(:disabled):hover {
          background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%) !important;
          transform: translateY(-1px);
        }

        .diag-error {
          margin: 14px 0 0;
          padding: 11px 14px;
          border: 1px solid #fecaca;
          border-radius: 8px;
          background: #fef2f2;
          color: #991b1b;
          font-size: 13px;
        }

        .diag-results-heading {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 16px;
          margin: 30px 0 14px;
        }

        .diag-results-heading h2 {
          margin: 0;
          color: #111827;
          font-size: 18px;
          font-weight: 750;
        }

        .diag-results-heading span {
          color: #6b7280;
          font-size: 12px;
        }

        .diag-top-grid {
          display: grid !important;
          grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
          gap: 12px !important;
          margin-bottom: 18px !important;
        }

        .diag-top-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          min-width: 0;
          padding: 15px 16px !important;
          border: 1px solid #e5e7eb;
          border-left: 4px solid #3b82f6 !important;
          border-radius: 12px !important;
          background: #fff !important;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, .1), 0 2px 4px -2px rgba(0, 0, 0, .06);
        }

        .diag-top-card strong {
          overflow: hidden;
          color: #6b7280;
          font-size: 12px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .diag-top-card div {
          flex: 0 0 auto;
          color: #111827;
          font-size: 22px !important;
          font-weight: 800;
        }

        .diag-table-wrap {
          overflow: auto;
          border: 1px solid #e5e7eb;
          border-radius: 16px;
          background: #fff;
          box-shadow: 0 10px 15px -3px rgba(0, 0, 0, .1), 0 4px 6px -2px rgba(0, 0, 0, .05);
        }

        .diag-table {
          width: 100%;
          min-width: 1050px;
          border-collapse: collapse !important;
          text-align: left;
        }

        .diag-table th {
          padding: 12px 14px !important;
          border-bottom: 1px solid #e5e7eb;
          background: #f8fafc;
          color: #6b7280;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: .75px;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .diag-table td {
          padding: 13px 14px !important;
          border-bottom: 1px solid #f3f4f6;
          color: #4b5563;
          font-size: 12px !important;
          line-height: 1.5;
          vertical-align: top !important;
        }

        .diag-table tbody tr:last-child td {
          border-bottom: 0;
        }

        .diag-table tbody tr:hover {
          background: #f9fafb;
        }

        .diag-code {
          display: inline-block;
          padding: 3px 7px;
          border: 1px solid #bfdbfe;
          border-radius: 6px;
          background: #eff6ff;
          color: #1d4ed8;
          font-size: 11px;
          font-weight: 800;
        }

        .diag-reference {
          color: #1d4ed8;
          font-size: 11px;
          overflow-wrap: anywhere;
        }

        .diag-cell-secondary {
          margin-top: 3px;
          color: #6b7280;
          overflow-wrap: anywhere;
        }

        .diag-state {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 8px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
        }

        .diag-state-open {
          background: #fef3c7;
          color: #92400e;
        }

        .diag-state-done {
          background: #dcfce7;
          color: #166534;
        }

        .diag-status-button {
          min-height: 32px;
          padding: 0 10px !important;
          background: #eff6ff !important;
          color: #1d4ed8;
          font-size: 11px;
          white-space: nowrap;
        }

        .diag-status-button:hover {
          background: #dbeafe !important;
        }

        .diag-empty {
          padding: 44px 20px;
          color: #6b7280;
          text-align: center;
        }

        .diag-empty svg {
          margin-bottom: 8px;
          color: #93c5fd;
        }

        .diag-pagination {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          margin-top: 16px;
        }

        .diag-page-button {
          min-height: 36px;
          padding: 0 12px !important;
          border: 1px solid #dbeafe !important;
          background: #fff !important;
          color: #1d4ed8;
          font-size: 12px;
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

          .diag-content {
            padding: 24px 16px 36px !important;
          }

          .diag-hero {
            align-items: flex-start;
            flex-direction: column;
            gap: 16px;
          }

          .diag-filter-form {
            grid-template-columns: 1fr;
          }

          .diag-search-button {
            width: 100%;
          }

          .diag-results-heading {
            align-items: flex-start;
            flex-direction: column;
            gap: 5px;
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

  return (

    <main className="diag-content">

      <section className="diag-hero">
        <div>
          <div className="diag-eyebrow"><Activity size={14} /> Observabilité · Espace administrateur</div>
          <h1>Centre de diagnostic</h1>
          <p>Suivi des erreurs et incidents de l'application</p>
        </div>
        <a className="diag-admin-link" href="/admin"><ArrowLeft size={15} /> Administration</a>
      </section>

      <section className="diag-filter-panel">
        <h2 className="diag-filter-heading"><Search size={16} /> Rechercher dans les événements</h2>

      <form
        className="diag-filter-form"
        onSubmit={e => {
          e.preventDefault();
          load(0);
        }}
      >

        <label className="diag-field">Clé de diagnostic
          <input type="password" ref={key} placeholder="Saisir la clé" required autoComplete="off" />
        </label>
        <label className="diag-field">Référence ou incident
          <input ref={q} placeholder="Référence, API, code, iOS…" maxLength={64} />
        </label>
        <label className="diag-field">État
          <select ref={done}>
            <option value="">Tous les événements</option>
            <option value="0">À traiter</option>
            <option value="1">Résolus</option>
          </select>
        </label>
        <button className="diag-search-button"><Search size={15} /> Rechercher</button>

      </form>
      </section>

      {err && <p role="alert" className="diag-error">
        <AlertTriangle size={15} style={{verticalAlign:'-3px', marginRight:8}} />
        {err}
      </p>}

      {data && (

        <>

          <div className="diag-results-heading">
            <h2>{data.total} événements enregistrés</h2>
            <span>Page {Math.floor(skip / 30) + 1} · 30 résultats maximum</span>
          </div>

          <div className="diag-top-grid">

            {data.top.map(t => (

              <div key={t._id} className="diag-top-card">
                <strong>{t._id}</strong>
                <div>{t.n}</div>
              </div>

            ))}

          </div>

          <div className="diag-table-wrap">

            <table className="diag-table">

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
                      <code className="diag-reference">{r.ref}</code>
                    </td>

                    <td>
                      <strong className="diag-code">
                        {r.code}
                      </strong>

                      <div className="diag-cell-secondary">{r.status}</div>
                      <div className="diag-cell-secondary">{r.reason}</div>
                    </td>

                    <td>
                      <div>{r.page}</div>
                      <div className="diag-cell-secondary">{r.method} {r.route}</div>
                    </td>

                    <td>{r.role}</td>

                    <td>
                      {r.device}
                      <br/>
                      <span className="diag-cell-secondary">{r.browser} {r.mode}</span>
                    </td>

                    <td>
                      {r.ms != null
                        ? r.ms + ' ms'
                        : '—'}
                    </td>

                    <td>

                      <div style={{display:'grid', gap:8, justifyItems:'start'}}>
                        <span className={`diag-state ${r.done ? 'diag-state-done' : 'diag-state-open'}`}>
                          {r.done ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
                          {r.done ? 'Résolu' : 'À traiter'}
                        </span>
                        <button className="diag-status-button" onClick={() => load(skip,r)}>
                          {r.done ? 'Rouvrir' : 'Marquer résolu'}
                        </button>
                      </div>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

            {!data.rows.length && <div className="diag-empty"><ShieldCheck size={24} /><div>Aucun événement ne correspond à ces filtres.</div></div>}

          </div>

          <div className="diag-pagination">

            <button
              className="diag-page-button"
              disabled={!skip}
              onClick={() => load(skip-30)}
            >
              <ChevronLeft size={15} /> Précédent
            </button>

            <button
              className="diag-page-button"
              disabled={skip+30 >= data.total}
              onClick={() => load(skip+30)}
            >
              Suivant <ChevronRight size={15} />
            </button>

          </div>

        </>

      )}

      {!data && !err && <div className="diag-empty" style={{marginTop:18, border:'1px dashed #cfdad3', borderRadius:8, background:'#fff'}}><ShieldCheck size={24} /><div>Entrez la clé de diagnostic puis lancez une recherche.</div></div>}

    </main>
  );
}
