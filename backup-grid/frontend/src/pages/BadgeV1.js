
import React, {
  useState,
  useRef,
  useEffect
} from 'react';

import { useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import Sidebar from '../components/Sidebar';

const dh = n => (n / 100).toFixed(2) + ' DH';

async function api(path, body) {

  const headers = {};

  if (!path.includes('/public/')) {
    headers.Authorization =
      'Bearer ' + localStorage.getItem('token');
  }

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch('/api/' + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    cache: 'no-store'
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw Error(
      data?.message ||
      'Erreur serveur ' + response.status
    );
  }

  return data;
}

export default function BadgeV1({ publicView }) {

  const { id } = useParams();

  const [d, set] = useState(null);
  const [msg, tell] = useState('');
  const [code, input] = useState('');
  const [edit, choose] = useState(null);
  const [amount, change] = useState('');
  const [busy, lock] = useState(false);

  const cam = useRef(null);
  const seq = useRef(0);

  async function stop() {

    const camera = cam.current;

    cam.current = null;

    if (camera?.isScanning) {
      await camera.stop().catch(() => {});
    }
  }

  useEffect(() => {

    let active = true;

    set(null);
    tell('');

    if (publicView) {

      api(
        id
          ? 'etudiants/public/' + encodeURIComponent(id)
          : 'etudiant/paiements'
      )
      .then(data => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) tell('Fiche indisponible');
      });
    }

    return () => {
      active = false;
      stop();
    };

  }, [id, publicView]);

  async function load(raw) {

    const request = ++seq.current;

    set(null);
    choose(null);
    tell('');

    const text = raw.trim();

    const key =
      text.match(
        /\/etudiant\/([a-f0-9]{24})\/?(?:[?#].*)?$/i
      )?.[1] || text;

    if (!/^[\w-]{1,50}$/.test(key)) {
      return tell('Badge invalide');
    }

    try {

      const data = await api('badge/' + key);

      if (request === seq.current) {
        set(data);
        input('');
      }

    } catch (err) {

      if (request === seq.current) {
        tell(err.message);
      }
    }
  }

  
  const [lens, lensSet] =
    useState('environment');

  const [devices, devicesSet] =
    useState([]);

  const switching = useRef(false);

  async function scan(value = lens) {

    if (switching.current) return;

    switching.current = true;

    ++seq.current;

    set(null);
    choose(null);
    tell('');

    try {

      await stop();

      const camera =
        new Html5Qrcode('badge-camera');

      cam.current = camera;

      const config =
        ['user', 'environment'].includes(value)
          ? { facingMode: value }
          : value;

      await camera.start(
        config,
        {
          fps: 8
        },
        text => {

          if (cam.current === camera) {
            stop();
            load(text);
          }

        }
      );

      if (cam.current !== camera) {

        if (camera.isScanning) {
          await camera.stop();
        }

        return;
      }

      const list =
        await navigator.mediaDevices.enumerateDevices();

      devicesSet(
        list.filter(
          device =>
            device.kind === 'videoinput' &&
            device.deviceId
        )
      );

    } catch (error) {

      await stop();

      tell(
        'Caméra indisponible. Vérifiez HTTPS, les permissions ou sélectionnez une autre caméra.'
      );

    } finally {

      switching.current = false;

    }
  }

  async function price(event) {

    event.preventDefault();

    if (busy) return;

    const amount =
      event.target.elements.tarif.value;

    if (!window.confirm(
      'Confirmer ' +
      amount +
      ' DH par mois pour ' +
      d.nomComplet +
      ' ? Tarif fixe.'
    )) {
      return;
    }

    lock(true);

    try {

      await api(
        'badge/' + d.id,
        {
          action: 'Tarif',
          amount,
          year: d.anneeScolaire
        }
      );

      await load(d.id);

    } catch (error) {

      tell(error.message);

    } finally {

      lock(false);

    }
  }

  async function save(event) {

    event.preventDefault();

    if (busy) return;

    const { x, action } = edit;

    const reason =
      event.target.elements.reason?.value || '';

    lock(true);
    tell('');

    try {

      await api('badge/' + d.id, {
        action,
        amount,
        reason,
        mois: x.mois,
        before: x.paye,
        v: d.v,
        du: d.du,
        year: d.anneeScolaire
      });

      await load(d.id);

    } catch (err) {

      set(null);
      choose(null);

      tell(
        err.message +
        ' — Rescannez avant tout nouvel encaissement.'
      );

    } finally {
      lock(false);
    }
  }

  return (
    <div className="badgeV">

  <style>{`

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

  `}</style>

      

      {!publicView && (
        <Sidebar
          onLogout={() => {
            localStorage.removeItem('token');
            localStorage.removeItem('role');
            window.location.assign('/login');
          }}
        />
      )}

      <main className={publicView ? 'ak public' : 'ak staff'}>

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

    <section>

          {!publicView && (
            <>
              <h2>Identifier un élève</h2>

   <p>
     Scannez la carte ou saisissez le code Massar.
   </p>

              
  <div
    style={{
      padding: '16px',
      margin: '16px 0',
      background: '#f8fafc',
      borderRadius: '14px',
      border: '1px solid #e2e8f0'
    }}
  >

    <label
      style={{
        display: 'block',
        fontWeight: 700,
        color: '#334155',
        marginBottom: '8px'
      }}
    >
      Sélectionner la caméra
    </label>

    <select
      aria-label="Sélectionner la caméra"
      disabled={busy}
      value={lens}

      style={{
        width: '100%',
        padding: '13px',
        borderRadius: '10px',
        border: '1px solid #cbd5e1',
        background: '#ffffff',
        fontSize: '16px',
        color: '#1e293b'
      }}

      onChange={event => {

        const value = event.target.value;

        lensSet(value);

        if (cam.current) {
          scan(value);
        }

      }}
    >

      <option value="environment">
        Caméra arrière
      </option>

      <option value="user">
        Caméra avant
      </option>

      {devices.map((device, index) => (

        <option
          key={device.deviceId}
          value={device.deviceId}
        >
          {device.label ||
            'Caméra ' + (index + 1)}
        </option>

      ))}

    </select>

  </div>

  <div id="badge-camera" />
  

              <form
                onSubmit={event => {
                  event.preventDefault();
                  stop();
                  load(code);
                }}
              >
                <fieldset disabled={busy}>

                  <button
                    type="button"
                    onClick={() => scan()}
                  >
                    Scanner
                  </button>

                  <button
                    type="button"
                    onClick={stop}
                  >
                    Arrêter
                  </button>

                  <input
                    placeholder="Code Massar ou QR"
                    required
                    value={code}
                    onChange={e => input(e.target.value)}
                  />

                  <button>Rechercher</button>

                </fieldset>
              </form>
            </>
          )}

          <p role="alert" style={{ color: '#b42318' }}>
            {msg}
          </p>

          {d && (
            <>
              {d.image && (
                <img
                  src={d.image}
                  width="72"
                  alt=""
                />
              )}

              <h2>{d.nomComplet}</h2>

              <p>
                {d.niveau} · {d.anneeScolaire} {d.codeMassar}
              </p>

              {publicView && (
                <p>
                  {d.actif ? 'Actif' : 'Inactif'}
                  {' · '}
                  {d.autorise
                    ? 'Sortie autorisée'
                    : 'Sortie non autorisée'}
                </p>
              )}

              {!publicView && !d.erreur && (

    <p className="akCount">

      {d.mois.filter(
        m => m.statut === 'Payé'
      ).length}

      {' / '}

      {d.mois.length} mois réglés

    </p>

  )}

  <details open>

                <summary>
                  Suivi des mensualités
                </summary>

                
  {!publicView && !(d.du > 0) && (

    <form
      onSubmit={price}

      style={{
        padding: '20px',
        background: '#fffbeb',
        border: '1px solid #fde68a',
        borderRadius: '16px',
        margin: '18px 0'
      }}
    >

      <h3
        style={{
          margin: '0 0 10px',
          color: '#92400e'
        }}
      >
        Définir la mensualité
      </h3>

      <p>
        Saisissez le tarif fixé lors de
        l'inscription de cet élève.
      </p>

      <label>

        Mensualité (DH)

        <input
          name="tarif"
          type="number"
          min="0.01"
          max="99999999"
          step="0.01"
          placeholder="Exemple : 800"
          required

          style={{
            width: '100%',
            padding: '14px',
            margin: '10px 0',
            fontSize: '16px'
          }}
        />

      </label>

      <button
        type="submit"
        disabled={busy}

        style={{
          background: '#15803d',
          padding: '13px 18px',
          borderRadius: '10px',
          color: '#ffffff',
          fontWeight: 700
        }}
      >
        {busy
          ? 'Enregistrement...'
          : 'Enregistrer le tarif'}
      </button>

    </form>

  )}

  {!publicView && d.erreur && (

    <p role="alert">
      {d.erreur}
    </p>

  )}

  {!d.mois.length ?
   (

                  <p>
                    {d.erreur || 'Suivi indisponible'}
                  </p>

                ) : d.mois.map(x => (

                  <article key={x.mois} data-state={x.statut}>

                    <strong>
                      {new Date(
                        x.mois + '-15'
                      ).toLocaleDateString(
                        'fr-FR',
                        {
                          month: 'long',
                          year: 'numeric'
                        }
                      )}
                    </strong>

                    {d.erreur
    ? <small>À vérifier</small>
    : <b
                      style={{
                        color:
                          x.statut === 'Payé'
                            ? '#087548'
                            : '#a34c05'
                      }}
                    >
                      {x.statut === 'Payé'
                        ? '🟢'
                        : '🟠'} {x.statut}
                    </b>} {!publicView && !d.erreur && (
                      <>
                        <div className="akCash">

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

  </div>

                        <div>
                          {[
                            'Valider',
                            'En cours',
                            'Modifier'
                          ].map(action => (

                            <button
                              key={action}
                              disabled={
                                busy ||
                                (
                                  action === 'Modifier'
                                    ? !x.paye
                                    : !x.reste
                                )
                              }
                              style={{
                                background:
                                  action === 'Valider'
                                    ? '#15803d'
                                    : action === 'Modifier'
                                      ? '#2563eb'
                                      : '#b45309'
                              }}
                              onClick={() => {
                                choose({ x, action });
                                change('');
                              }}
                            >
                              {action}
                            </button>

                          ))}
                        </div>

                        {edit?.x === x && (

                          <form onSubmit={save}>

                            {edit.action === 'Valider' ? (

                              'Encaisser le solde ' +
                              dh(x.reste)

                            ) : (

                              <>
                                <label>

                                  {edit.action === 'Modifier'
                                    ? 'Nouveau cumul versé'
                                    : 'Nouveau versement'}

                                  {' (DH)'}

                                  <input
                                    type="number"
                                    required
                                    step=".01"
                                    min={
                                      edit.action === 'Modifier'
                                        ? 0
                                        : 0.01
                                    }
                                    max={
                                      (
                                        edit.action === 'Modifier'
                                          ? d.du
                                          : x.reste
                                      ) / 100
                                    }
                                    value={amount}
                                    onChange={e =>
                                      change(e.target.value)
                                    }
                                  />

                                </label>

                                {edit.action === 'Modifier' && (

                                  <input
                                    name="reason"
                                    placeholder="Motif obligatoire"
                                    minLength={3}
                                    maxLength={250}
                                    required
                                  />

                                )}

                                <p>
                                  Reste après opération
                                  {' '}
                                  {dh(
                                    (
                                      edit.action === 'Modifier'
                                        ? d.du
                                        : x.reste
                                    ) -
                                    Math.round(
                                      Number(amount) * 100
                                    )
                                  )}
                                </p>
                              </>
                            )}

                            <button disabled={busy}>
                              Confirmer
                            </button>

                            <button
                              disabled={busy}
                              type="button"
                              onClick={() => choose(null)}
                            >
                              Annuler
                            </button>

                          </form>
                        )}

                      </>
                    )}

                  </article>

                ))}

              </details>

              {!publicView && (

                <details>

                  <summary>Journal badge</summary>

                  {d.journal.map((j, i) => (

                    <p key={i}>

                      {new Date(
                        j.date
                      ).toLocaleString('fr-FR')}

                      {' · '}{j.mois}
                      {' · '}{j.action}
                      {' · '}{dh(j.delta)}
                      {' · '}{j.role}
                      {' '}{j.by}
                      {' '}{j.reason}

                    </p>

                  ))}

                </details>

              )}

            </>
          )}

        </section>
      </main>

    </div>
  );
}
