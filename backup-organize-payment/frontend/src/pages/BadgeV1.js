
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

  const form =
    new FormData(event.currentTarget);

  const amount =
    form.get('tarif');

  const reason =
    '';

  if (busy) return;

  const confirmation =
    window.confirm(

      d.nomComplet +

      ' • ' +

      d.anneeScolaire +

      ' : ' +

      dh(d.du || 0) +

      ' → ' +

      amount +

      ' DH sur les 10 mois, y compris les mois réglés ?'

    );

  if (!confirmation) {
    return;
  }

  lock(true);

  tell('');

  try {

    await api(

      'badge/' + d.id,

      {

        action: 'Tarif',

        amount,

        reason,

        year: d.anneeScolaire,

        v: d.v,

        before: d.du || 0

      }
    );

    await load(d.id);

  } catch (err) {

    tell(err.message);

  } finally {

    lock(false);

  }
}

async function save(event) {

    event.preventDefault();

    if (busy) return;

    const { x, action } = edit;

    const reason =
      '';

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
    <div className={publicView ? "badgeV" : "badgeV cleanPay"}>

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

          <p id="ak-result" role="alert" style={{ color: '#b42318' }}>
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

                
  
  {!publicView && (

    <details
      key={d.id + '-' + d.v}
      open={!d.du}
      className="akTarif"
    >

      <summary>

        Modifier la mensualité

        {' • '}

        {dh(d.du || 0)}

      </summary>

      <form
        onSubmit={price}
        style={{
          padding: '14px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px'
        }}
      >

        <input
          required
          name="tarif"
          type="number"
          step=".01"
          min=".01"
          placeholder="Nouveau tarif DH"
        />

        

        <button disabled={busy}>
          Confirmer le tarif
        </button>

      </form>

      {d.tarifs?.map((t, i) => (

        <p key={i}>

          {new Date(t.date)
            .toLocaleString('fr-FR')}

          {' • '}

          {dh(t.avant)}

          {' → '}

          {dh(t.apres)}

          {' • '}

          {t.reason}

          {' • '}

          {t.role}

          {' '}

          {t.by}

        </p>

      ))}

    </details>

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

                  <article id={"month-"+x.mois} key={x.mois} data-state={x.statut}>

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

                        
  <select

    aria-label={'Action ' + x.mois}

    disabled={busy}

    value={
      edit?.x === x
        ? edit.action
        : ''
    }

    onChange={event => {

      const action =
        event.target.value;

      choose(

        action
          ? { x, action }
          : null

      );

      change('');

    }}

  >

    <option value="">
      Actions
    </option>

    {x.reste > 0 && (

      <option value="Valider">
        Solder
      </option>

    )}

    {x.reste > 0 && (

      <option value="En cours">
        Ajouter un versement
      </option>

    )}

    {x.paye > 0 && (

      <option value="Modifier">
        Corriger le cumul
      </option>

    )}

  </select>
  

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

        
  {!publicView && (

    <Grid

      current={d}

      busy={busy}

      select={async (id, month) => {

        await stop();

        await load(id);

        requestAnimationFrame(() => {

          requestAnimationFrame(() => {

            const target =
              document.getElementById(
                'month-' + month
              ) ||

              document.getElementById(
                'ak-result'
              );

            target?.scrollIntoView({

              behavior: 'smooth',

              block: 'center'

            });

          });

        });

      }}

    />

  )}

  
  <style>{`

    .cleanPay.badgeV {

      background: #f6f7f9;
      min-height: 100vh;
      width: 100%;
    }

    .cleanPay .ak.staff {

      width: auto;
      max-width: none;
      min-width: 0;

      margin: 0;

      padding: 76px 16px 32px;

      transition: margin-left .2s;

      box-sizing: border-box;
    }

    /* SIDEBAR DESKTOP */

    @media(min-width: 769px) {

      .badgeV.cleanPay:has(.sidebar.show)
      .ak.staff {

        margin-left:
          var(--sidebar-width, 280px);

      }

    }

    /* EN-TETE */

    .cleanPay .ak .akTop,
    .cleanPay .ak > section {

      background: white;

      color: #243043;

      box-shadow: none;

      max-width: 1440px;

      border-radius: 0;

      padding: 16px;

    }

    .cleanPay .ak .akTop {

      border-bottom:
        1px solid #e5e7eb;

      border-radius: 10px 10px 0 0;
    }

    .cleanPay .ak .akTop img,
    .cleanPay .ak .akTop small {

      display: none;

    }

    .cleanPay .ak .akTop h1 {

      font-size: 21px;

      font-weight: 650;

      color: #243043;

    }

    .cleanPay .ak h2 {

      font-size: 17px;

      color: #243043;

      font-weight: 600;

    }

    /* BOUTONS ET INPUTS */

    .cleanPay .ak :is(
      button,
      select,
      input,
      summary
    ) {

      font-size: 14px;

      border-radius: 7px;

      border:
        1px solid #dbe0e7;

      background: white;

      color: #243043;

      padding: 9px;

      min-height: 42px;

      max-width: 100%;

      min-width: 0;

      font-weight: 500;

      box-shadow: none;

    }

    .cleanPay .ak button:hover {

      background: #f1f5f9;

      border-color: #94a3b8;

    }

    .cleanPay .ak form button[type=submit],

    .cleanPay .ak form
    button:first-of-type:not([type=button]),

    .cleanPay .ak fieldset button:last-child {

      background: #254873;

      color: white;

      border-color: #254873;

    }

    .cleanPay .ak input:focus,
    .cleanPay .ak select:focus {

      outline: 2px solid #bfdbfe;

      border-color: #64748b;

      box-shadow: none;

    }

    /* SUPPRIMER LES DECORATIONS */

    .cleanPay .ak .akCount,
    .cleanPay .ak .gridLegend {

      display: none;

    }

    .cleanPay .ak .akCash strong,
    .cleanPay .ak .mobileAmounts strong,
    .cleanPay .ak .name {

      color: #243043 !important;

    }

    .cleanPay .ak .mobileAmounts,
    .cleanPay .ak article form,
    .cleanPay .ak summary,
    .cleanPay .ak .sheet th {

      background: #f7f8fa;

      color: #243043;

    }

    .cleanPay .ak summary {

      border: 0;

      border-bottom:
        1px solid #e5e7eb;

      font-weight: 600;

      cursor: pointer;

    }

    .cleanPay .ak details {

      padding-top: 8px;

    }

    /* MENSUALITES */

    .cleanPay .ak .cardGridStudent,
    .cleanPay .ak article {

      border: 0;

      border-radius: 0;

      border-bottom:
        1px solid #e5e7eb;

      box-shadow: none;

      padding: 12px 0;

    }

    .cleanPay .ak article {

      grid-template-columns:
        1fr auto;

      gap: 10px;

      margin: 0;

    }

    .cleanPay .ak article > select {

      grid-column: 1/-1;

      width: 100%;

    }

    .cleanPay .ak article > b {

      font-size: 12px;

      font-weight: 500;

      padding: 5px 9px;

    }

    .cleanPay .ak article > strong {

      font-size: 14px;

      font-weight: 600;

    }

    /* TABLEAU EXCEL */

    .cleanPay .ak .dot {

      background: white !important;

      border: 1px solid #e5e7eb;

      font-size: 14px;

      border-radius: 6px;

    }

    .cleanPay .ak .sheet {

      max-width: 100%;

      overflow: auto;

      border-radius: 8px;

      border: 1px solid #e5e7eb;

    }

    .cleanPay .ak .sheet th {

      font-size: 13px;

      font-weight: 600;

      background: #f1f5f9;

    }

    .cleanPay .ak .sheet td {

      font-size: 13px;

    }

    .cleanPay .ak .gridFilters {

      gap: 6px;

    }

    .cleanPay .ak .gridFilters button {

      font-size: 13px;

      background: white;

      color: #243043;

    }

    .cleanPay .ak .name {

      border: 0;

      background: transparent;

      text-align: left;

      font-weight: 600;

    }

    .cleanPay .ak .name:hover {

      text-decoration: underline;

    }

    /* GRAND ECRAN */

    @media(min-width: 1250px) {

      .cleanPay .ak.staff article {

        grid-template-columns:

          135px

          110px

          minmax(0, 1fr)

          175px;

      }

      .cleanPay .ak.staff article > select,

      .cleanPay .ak.staff article .akCash {

        grid-column: auto;

      }

    }

    /* TELEPHONE */

    @media(max-width: 768px) {

      .cleanPay .ak.staff {

        margin-left: 0 !important;

        width: 100%;

        padding: 72px 6px 24px;

      }

      .cleanPay .ak > section {

        padding: 12px;

      }

      .cleanPay .ak .akTop {

        padding: 14px 12px;

      }

      .cleanPay .ak .akTop h1 {

        font-size: 19px;

      }

      .cleanPay .ak :is(input, select) {

        font-size: 16px;

        width: 100%;

      }

      .cleanPay .ak .gridFilters
      :is(select, button) {

        flex: 1 1 44%;

      }

      .cleanPay .ak .gridFilters input {

        flex: 1 1 100%;

      }

      .cleanPay .ak .dot {

        font-size: 12px;

        padding: 4px;

        min-width: 0;

      }

      .cleanPay .ak .mobileAmounts {

        padding: 8px 0;

        background: white;

      }

      .cleanPay .ak .cardGridStudent {

        padding: 14px 0;

        margin: 0;

      }

      .cleanPay .ak .akCash strong {

        font-size: 12px;

      }

    }

  `}</style>

  </section>
  </main>
  

    </div>
  );
}


function Grid({ current, busy, select }) {

  const months =
    'Sep Oct Nov Déc Jan Fév Mar Avr Mai Juin'
    .split(' ');

  const now = new Date();

  const y = now.getFullYear() -
    (now.getMonth() < 8 ? 1 : 0);

  const [year, Y] = useState('');

  const [list, L] = useState(null);

  const [error, E] = useState('');

  const [search, S] = useState('');

  const [level, N] = useState('');

  const [status, T] = useState('');

  const [month, M] = useState(
    Math.min(
      9,
      (now.getMonth() + 4) % 12
    )
  );

  const [page, G] = useState(0);

  const [table, A] = useState(false);

  const [tick, R] = useState(0);

  useEffect(() => {

    let live = true;

    L(null);
    E('');

    api(
      'badge-grid?year=' +
      encodeURIComponent(year)
    )

    .then(data => {

      if (!live) return;

      if (!data.items) {
        throw Error(
          'Mettez à jour le serveur'
        );
      }

      const active =
        y + '/' + (y + 1);

      if (
        !year &&
        data.year !== active &&
        data.years.includes(active)
      ) {
        Y(active);
        return;
      }

      L(data);

    })

    .catch(err => {

      if (live) {
        E(err.message);
      }

    });

    return () => {
      live = false;
    };

  }, [year, current, tick, y]);

  const all = list?.items || [];

  const state = (x, i) =>

    x.error

      ? 'À vérifier'

      : x.paid[i] === x.du

        ? 'Payé'

        : 'En cours';

  const rows = all.filter(x =>

    (
      !level ||
      level === x.level
    ) &&

    (
      !status ||
      state(x, month) === status
    ) &&

    [x.name, x.code]

      .join(' ')

      .toLowerCase()

      .includes(
        search.trim().toLowerCase()
      )

  );

  const p = Math.min(

    page,

    Math.max(
      0,
      Math.ceil(rows.length / 25) - 1
    )
  );

  const total = x =>
    x.paid.reduce(
      (a, b) => a + b,
      0
    );

  const valid =
    rows.filter(x => !x.error);

  async function excel() {

    try {

      const Excel =
        (await import('exceljs')).default;

      const book = new Excel.Workbook();

      book.creator = 'Alfred Kastler';

      const sheet = book.addWorksheet(

        'Mensualités',

        {
          views: [
            {
              state: 'frozen',
              xSplit: 2,
              ySplit: 1
            }
          ]
        }
      );

      sheet.addRow([

        'Année',
        'Élève',
        'Massar',
        'Niveau',
        'Tarif DH',
        'Versé annuel',
        'Reste annuel',

        ...months.flatMap(m => [
          m,
          m + ' versé',
          m + ' reste'
        ])

      ]);

      for (const x of rows) {

        const line = sheet.addRow([

          list.year,

          String(x.name || ''),

          String(x.code || ''),

          String(x.level || ''),

          x.du ? x.du / 100 : null,

          x.error
            ? null
            : total(x) / 100,

          x.error
            ? null
            : (10 * x.du - total(x)) / 100,

          ...months.flatMap((m, i) => [

            state(x, i),

            x.error
              ? null
              : x.paid[i] / 100,

            x.error
              ? null
              : (x.du - x.paid[i]) / 100

          ])

        ]);

        months.forEach((m, i) => {

          const cell =
            line.getCell(8 + i * 3);

          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: {

              argb: x.error

                ? 'FFE2E8F0'

                : state(x, i) === 'Payé'

                  ? 'FFDCFCE7'

                  : 'FFFFEDD5'

            }
          };

        });
      }

      sheet.columns.forEach((column, i) => {

        column.width =
          i === 1 ? 34 : 17;

      });

      sheet.getRow(1).height = 26;

      sheet.getRow(1).eachCell(cell => {

        cell.font = {
          bold: true,
          color: {
            argb: 'FFFFFFFF'
          }
        };

        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FF4338CA'
          }
        };

        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle'
        };

      });

      sheet.autoFilter = 'A1:AK1';

      const buffer =
        await book.xlsx.writeBuffer();

      const blob = new Blob(
        [buffer],
        {
          type:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }
      );

      const a =
        document.createElement('a');

      a.href =
        URL.createObjectURL(blob);

      a.download =
        'Paiements-' +
        list.year.replace('/', '-') +
        '.xlsx';

      document.body.appendChild(a);

      a.click();

      a.remove();

      setTimeout(
        () => URL.revokeObjectURL(a.href),
        60000
      );

    } catch (err) {

      E(
        'Export impossible : ' +
        err.message
      );

    }
  }

  // ====================================
  // FILTRES
  // ====================================

  const menu = (
    label,
    items,
    value,
    change
  ) => (

    <select

      aria-label={label}

      value={value}

      onChange={event => {

        change(event.target.value);

        G(0);

      }}

    >

      {items.map(item => (

        <option
          key={item}
          value={item}
        >
          {item || label}
        </option>

      ))}

    </select>
  );

  // ====================================
  // DESIGN
  // ====================================

  return (

    <div
      className={
        table
          ? 'akGrid'
          : 'akGrid auto'
      }
    >

      <style>{`

        .akGrid {
          clear: both;
          margin-top: 28px;
          border-top: 1px solid #e2e8f0;
          padding-top: 24px;
          min-width: 0;
        }

        .akGrid h2 {
          color: #172554;
          font-size: 23px;
          font-weight: 800;
          margin-bottom: 8px;
        }

        .akGrid .gridFilters {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin: 18px 0;
          align-items: center;
        }

        .akGrid select {
          padding: 11px;
          border: 1px solid #dbe2ee;
          border-radius: 11px;
          background: white;
          color: #24324a;
          font-size: 16px;
          max-width: 100%;
          min-height: 44px;
        }

        .akGrid .gridFilters input {
          min-width: 140px;
          flex: 1;
        }

        .akGrid .gridStats {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 18px;
        }

        .akGrid .gridStat {
          background: #eef2ff;
          padding: 18px;
          border-radius: 16px;
          color: #3730a3;
          border: 1px solid #e0e7ff;
        }

        .akGrid .gridStat strong {
          display: block;
          font-size: 23px;
          font-weight: 800;
          margin-top: 6px;
          overflow-wrap: anywhere;
        }

        .akGrid .gridStat.green {
          background: #ecfdf5;
          border-color: #d1fae5;
          color: #047857;
        }

        .akGrid .gridStat.orange {
          background: #fff7ed;
          border-color: #ffedd5;
          color: #b45309;
        }

        .akGrid .gridMoney {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 14px;
          padding: 18px;
          background: linear-gradient(
            120deg,
            #4338ca,
            #6d28d9
          );
          border-radius: 16px;
          color: white;
          margin-bottom: 18px;
        }

        .akGrid .gridMoney strong {
          display: block;
          font-size: 21px;
          margin-top: 5px;
        }

        .akGrid .sheet {
          overflow: auto;
          max-height: 68vh;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          -webkit-overflow-scrolling: touch;
        }

        .akGrid table {
          width: 100%;
          border-spacing: 0;
          border-collapse: separate;
          font-size: 14px;
        }

        .akGrid :is(th, td) {
          padding: 8px;
          background: white;
          color: #24324a;
          white-space: nowrap;
          border-bottom: 1px solid #edf0fa;
          text-align: left;
        }

        .akGrid tr:hover td {
          background: #f8faff;
        }

        .akGrid tr > :first-child {
          position: sticky;
          left: 0;
          z-index: 1;
          border-right: 1px solid #e2e8f0;
        }

        .akGrid th {
          position: sticky;
          top: 0;
          background: #eef2ff;
          color: #3730a3;
          z-index: 2;
          padding: 15px 8px;
        }

        .akGrid thead th:first-child {
          z-index: 3;
        }

        .akGrid .name {
          background: transparent;
          color: #4338ca;
          text-align: left;
          max-width: 220px;
          white-space: normal;
          padding: 5px;
          font-size: 14px;
          font-weight: 700;
        }

        .akGrid .name small {
          color: #64748b;
          font-weight: 400;
        }

        .akGrid .dot {
          font-size: 13px;
          padding: 4px;
          min-width: 44px;
          border-radius: 10px;
          font-weight: 800;
        }

        .akGrid .cards {
          display: none;
        }

        .akGrid .paginationGrid {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
          margin-top: 20px;
        }

        .akGrid .excelButton {
          background: #047857;
        }

        .akGrid .gridLegend {
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
          font-size: 13px;
          margin-bottom: 15px;
          color: #475569;
        }

        @media(max-width: 800px) {

          .akGrid.auto .sheet {
            display: none;
          }

          .akGrid.auto .cards {
            display: block;
          }

          .akGrid .cardGridStudent {
            background: white;
            border: 1px solid #dde3ee;
            border-radius: 17px;
            margin: 12px 0;
            padding: 14px;
            box-shadow: 0 4px 12px #142d5008;
          }

          .akGrid .dots {
            display: grid;
            grid-template-columns:
              repeat(5, minmax(0, 1fr));
            gap: 5px;
          }

          .akGrid .name {
            max-width: 160px;
          }

          .akGrid .gridFilters > * {
            flex: 1 1 42%;
          }

          .akGrid .gridFilters input {
            flex-basis: 100%;
          }

          .akGrid .gridStat {
            padding: 11px;
            font-size: 12px;
          }

          .akGrid .gridStat strong {
            font-size: 20px;
          }

          .akGrid .gridStats {
            gap: 6px;
          }

          .akGrid .gridMoney strong {
            font-size: 17px;
          }

          .akGrid .dot {
            min-width: 0;
            font-size: 12px;
            min-height: 48px;
          }

          .akGrid .mobileAmounts {
            background: #f8fafc;
            border-radius: 12px;
            padding: 12px;
            margin: 10px 0;
          }

          .akGrid .mobileAmounts > div {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            padding: 5px 0;
            font-size: 13px;
          }

        }

      `}</style>

      <h2>Suivi des élèves</h2>

      <p>
        Sélectionnez un élève ou un mois
        pour enregistrer un paiement.
      </p>

      <div className="gridFilters">

        {menu(
          'Année',
          list?.years || [],
          list?.year || '',
          value => {
            Y(value);
            N('');
          }
        )}

        <input
          placeholder="Nom ou code Massar"
          value={search}

          onChange={event => {

            S(event.target.value);

            G(0);

          }}
        />

        {menu(
          'Tous niveaux',

          [
            '',
            ...new Set(
              all.map(x => x.level)
                .filter(Boolean)
            )
          ],

          level,

          N
        )}

        {menu(
          'Mois',
          months,
          months[month],
          value => M(
            months.indexOf(value)
          )
        )}

        {menu(

          'Tous statuts',

          [
            '',
            'Payé',
            'En cours',
            'À vérifier'
          ],

          status,

          T
        )}

        <button
          onClick={() => R(tick + 1)}
        >
          Actualiser
        </button>

        <button
          onClick={() => A(!table)}
        >
          {table ? 'Auto' : 'Tableau'}
        </button>

        <button

          className="excelButton"

          disabled={!rows.length}

          onClick={excel}
        >
          Excel · {rows.length}
        </button>

      </div>

      {error && (
        <p role="alert">{error}</p>
      )}

      {!list && !error && (
        <p>Chargement des élèves...</p>
      )}

      {list && (

        <>

          {rows.length > valid.length && (

            <p role="alert">

              {rows.length - valid.length}

              {' dossier(s) à vérifier, exclus des montants.'}

            </p>

          )}

          <div className="gridLegend">

            <span>🟢 Payé</span>

            <span>🟠 En cours</span>

            <span>⚪ À vérifier</span>

          </div>

          <div className="sheet">

            <table>

              <thead>

                <tr>

                  {[
                    'Élève',
                    'Niveau',
                    'Tarif',
                    'Versé annuel',
                    'Reste annuel',
                    ...months
                  ].map(item => (

                    <th key={item}>
                      {item}
                    </th>

                  ))}

                </tr>

              </thead>

              <tbody>

                {rows.slice(
                  p * 25,
                  p * 25 + 25
                ).map(x => (

                  <tr key={x.id}>

                    {cells(x, false)}

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          <div className="cards">

            {rows.slice(
              p * 25,
              p * 25 + 25
            ).map(x => (

              <div

                key={x.id}

                className="cardGridStudent"

              >

                {cells(x, true)}

              </div>

            ))}

          </div>

          {!rows.length && (
            <p>Aucun élève trouvé.</p>
          )}

          <div className="paginationGrid">

            <button

              disabled={!p}

              onClick={() => G(p - 1)}

            >
              Précédent
            </button>

            <span>

              {p + 1}

              {' / '}

              {Math.max(
                1,
                Math.ceil(rows.length / 25)
              )}

            </span>

            <button

              disabled={
                (p + 1) * 25 >= rows.length
              }

              onClick={() => G(p + 1)}

            >
              Suivant
            </button>

          </div>

        </>

      )}

    </div>

  );

  // ====================================
  // CELLULES PC ET MOBILE
  // ====================================

  function cells(x, card) {

    const name = (

      <button

        className="name"

        disabled={busy}

        onClick={() => select(x.id)}

      >

        {x.name}

        <br />

        <small>{x.code}</small>

      </button>

    );

    const amounts = [

      x.du
        ? dh(x.du)
        : '—',

      x.error
        ? '—'
        : dh(total(x)),

      x.error
        ? '—'
        : dh(x.du * 10 - total(x))

    ];

    const dots = months.map((m, i) => {

      const date =

        (
          +list.year.slice(0, 4) +
          (i >= 4 ? 1 : 0)
        )

        + '-' +

        String(
          (8 + i) % 12 + 1
        ).padStart(2, '0');

      const paid =
        state(x, i) === 'Payé';

      const button = (

        <button

          key={m}

          disabled={busy}

          className="dot"

          title={
            m + ' ' + state(x, i)
          }

          aria-label={
            m + ' ' + state(x, i)
          }

          style={{

            background: x.error

              ? '#eeeeee'

              : paid

                ? '#dcfce7'

                : '#ffedd5',

            color: x.error

              ? '#444444'

              : paid

                ? '#166534'

                : '#9a3412'

          }}

          onClick={() =>
            select(x.id, date)
          }

        >

          {card && (
            <>
              {m}
              <br />
            </>
          )}

          {x.error
            ? '?'
            : paid
              ? '✓'
              : '…'}

        </button>

      );

      return card

        ? button

        : (
          <td key={m}>
            {button}
          </td>
        );

    });

    if (card) {

      return (

        <>

          {name}

          <strong>{x.level}</strong>

          <div className="mobileAmounts">

            <div>
              <span>Mensualité</span>
              <strong>{amounts[0]}</strong>
            </div>

            <div>
              <span>Versé annuel</span>

              <strong
                style={{
                  color: '#047857'
                }}
              >
                {amounts[1]}
              </strong>
            </div>

            <div>
              <span>Reste annuel</span>

              <strong
                style={{
                  color: '#b45309'
                }}
              >
                {amounts[2]}
              </strong>
            </div>

          </div>

          <div className="dots">
            {dots}
          </div>

        </>

      );
    }

    return (

      <>

        <td>{name}</td>

        <td>{x.level}</td>

        {amounts.map((amount, index) => (

          <td key={index}>
            {amount}
          </td>

        ))}

        {dots}

      </>

    );
  }
}
