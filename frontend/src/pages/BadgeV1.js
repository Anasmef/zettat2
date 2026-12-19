

import Header from '../components/Header';

import Grid from './payments/PaymentGrid';

import {
  api,
  dh
} from './payments/paymentApi';

import './payments/payments.css';

import './payments/dashboardBlue.css';


import React, {
  useState,
  useRef,
  useEffect
} from 'react';

import { useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import Sidebar from '../components/Sidebar';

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

  

      

      {!publicView && (
        <Sidebar
          onLogout={() => {
            localStorage.removeItem('token');
            localStorage.removeItem('role');
            window.location.assign('/login');
          }}
        />
      )}

      {!publicView && <Header />}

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

  
  

  </section>
  </main>
  

    </div>
  );
}


