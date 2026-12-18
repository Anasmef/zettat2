const fs = require('fs');

const dir = 'backup-repair1/';
const data = {};

const read = f => fs.readFileSync(f, 'utf8');

// ======================================
// RESTAURATION
// ======================================

if (process.argv[2] === 'rollback') {

  const files = JSON.parse(
    read(dir + 'files.json')
  );

  for (const file of files) {
    fs.copyFileSync(dir + file, file);
  }

  console.log('Original files restored');
  process.exit();
}

let f;

function sub(search, replacement) {

  const source = data[f] ?? read(f);

  const result = source.replace(
    search,
    replacement
  );

  if (result === source) {
    throw Error(
      'Compatibility error: ' +
      f + ' | ' + search
    );
  }

  data[f] = result;
}

const src = 'frontend/src/';

// ======================================
// 1. CORRECTION NOTIFICATIONS 403
// ======================================

f = 'backend/app-routes/notifications.js';

sub(
  /'\/api\/notifications',\s*authAdminOrInscripteurOrPaiementManager/,
  "'/api/staff/notifications', authAdminOrInscripteurOrPaiementManager"
);

f = src + 'components/NotificationCenter.js';

sub(
  '${API_BASE}/notifications`',
  '${API_BASE}/staff/notifications`'
);

console.log('Notifications routes OK');

// ======================================
// 2. RESTAURER LA PAGE PUBLIQUE
// ======================================

f = src + 'App.js';

sub(
  /path="\/etudiant\/:id"\s+element=\{<BadgeV1 publicView\s*\/>\}/,
  'path="/etudiant/:id" element={<EtudiantPublic />}'
);

console.log('Public route OK');

// ======================================
// 3. AJOUT DES MENSUALITES
// ======================================

f = src + 'pages/EtudiantPublic.js';

sub(
  /\{\/\* Identité \*\/\}[\s\S]*?\{\/\* Scolarité \*\/\}/,

  `
  <details
    style={{
      ...styles.section,
      background: '#ffffff',
      borderRadius: '16px',
      padding: '18px',
      marginBottom: '18px',
      border: '1px solid #e2e8f0'
    }}
    open
  >

    <summary
      style={{
        cursor: 'pointer',
        fontWeight: 700,
        fontSize: '17px',
        color: '#b91c1c',
        padding: '8px 0'
      }}
    >
      Suivi des mensualités
    </summary>

    {etudiant.mois?.length ? (

      etudiant.mois.map(m => (

        <div
          key={m.mois}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            padding: '14px 0',
            borderBottom: '1px solid #e5e7eb'
          }}
        >

          <span
            style={{
              textTransform: 'capitalize',
              color: '#1e293b',
              fontWeight: 600,
              fontSize: '14px'
            }}
          >
            {new Date(
              m.mois + '-15'
            ).toLocaleDateString(
              'fr-FR',
              {
                month: 'long',
                year: 'numeric'
              }
            )}
          </span>

          <span
            style={{
              background:
                m.statut === 'Payé'
                  ? '#dcfce7'
                  : '#ffedd5',

              color:
                m.statut === 'Payé'
                  ? '#166534'
                  : '#9a3412',

              padding: '6px 12px',
              borderRadius: '30px',
              fontSize: '13px',
              fontWeight: 700,
              whiteSpace: 'nowrap'
            }}
          >
            {m.statut === 'Payé'
              ? '🟢 Payé'
              : '🟠 En cours'}
          </span>

        </div>

      ))

    ) : (

      <p style={{
        color: '#64748b',
        padding: '12px 0'
      }}>
        Suivi en vérification auprès du secrétariat.
      </p>

    )}

  </details>
  `
);

// Ne pas afficher les coordonnées privées.

sub(
  /\{\/\* Contact Étudiant \*\/\}[\s\S]*?\{\/\* Informations de l'école \*\/\}/,
  ''
);

sub(
  /<InfoItem icon=\{CreditCard\} label="Code Massar"[^>]+>/,
  ''
);

sub(
  /'2025\/2026'/g,
  "'À vérifier'"
);

console.log('Public student card OK');

// ======================================
// 4. BACKEND BADGE
// ======================================

f = 'backend/badge.js';

sub(
  /const (a|start)\s*=\s*Number\((y|year)\?\.slice\(0,\s*4\)\)/,

  `
  const card = {
    nomComplet,
    niveau,
    image,
    actif,
    autorise,
    anneeScolaire: e.anneeScolaire,
    transport: !!e.transport,

    cours: (e.cours || []).filter(
      c => typeof c === 'string'
    )
  };

  $&`
);

const long = data[f].includes('const start');

const res = long ? 'res' : 'r';
const req = long ? 'req' : 'q';

sub(
  /return fail\('Année scolaire à vérifier',\s*409\)/,

  `return staff
    ? fail('Année scolaire à vérifier', 409)
    : ${res}.json({
        ...card,
        mois: []
      })`
);

sub(
  /const info\s*=\s*\{/,
  'const info = { ...card,'
);

// ======================================
// 5. ENREGISTRER LA MENSUALITE MANQUANTE
// ======================================

sub(
  /const du\s*=\s*cents\(e.mensualite\)/,

  `
  const du = cents(e.mensualite);

  if (
    staff &&
    ${req}.method === 'POST' &&
    ${req}.body?.action === 'Tarif'
  ) {

    const price = cents(${req}.body.amount);

    if (
      !(price > 0) ||
      du > 0 ||
      ${long ? 'document' : 'doc'} ||
      ${req}.body.year !== e.anneeScolaire
    ) {

      return fail(
        'Tarif déjà enregistré ou à vérifier',
        409
      );

    }

    const resultTarif = await E.updateOne(
      {
        _id: e._id,
        anneeScolaire: e.anneeScolaire,
        mensualite: {
          $in: [null, 0]
        }
      },
      {
        $set: {
          mensualite: price / 100
        }
      }
    );

    if (!resultTarif.modifiedCount) {
      return fail('Actualisez la fiche', 409);
    }

    return ${res}.json({
      ok: true
    });
  }
  `
);

console.log('Monthly price backend OK');

// ======================================
// 6. CAMERA ET MENSUALITE FRONTEND
// ======================================

f = src + 'pages/BadgeV1.js';

sub(
  /async function scan\(\)\s*\{[\s\S]*?(?=async function save)/,

  `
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

  `
);

sub(
  'onClick={scan}',
  'onClick={() => scan()}'
);

// ======================================
// 7. SELECTEUR DE CAMERA
// ======================================

sub(
  /<div id="badge-camera"\s*\/>/,

  `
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

  $&
  `
);

console.log('Camera selection OK');

// ======================================
// 8. AFFICHAGE DE LA MENSUALITE
// ======================================

sub(
  /\{d.erreur\s*\|\|\s*!d.mois.length\s*\?/,

  `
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
  `
);

// Afficher les mois même en cas de problème.
// Bloquer uniquement les opérations non fiables.

sub(
  /<b\s+style=\{\{\s*color:\s*x.statut/,

  `{d.erreur
    ? <small>À vérifier</small>
    : $&`
);

sub(
  /<\/b>\s*\{!publicView\s*&&/,

  '</b>} {!publicView && !d.erreur &&'
);

console.log('Monthly table OK');

// ======================================
// 9. VERIFICATION
// ======================================

const parser = require(
  require.resolve('@babel/parser', {
    paths: [process.cwd() + '/frontend']
  })
);

for (const [name, content] of
  Object.entries(data)) {

  parser.parse(content, {
    sourceType: 'unambiguous',
    plugins: ['jsx']
  });

  console.log('OK:', name);
}

console.log('All compatibility checks passed');

// ======================================
// 10. APPLICATION
// ======================================

if (process.argv[2] === 'apply') {

  if (fs.existsSync(dir)) {
    throw Error(
      'Backup already exists - stopped'
    );
  }

  fs.mkdirSync(dir);

  for (const name in data) {

    fs.mkdirSync(
      require('path').dirname(dir + name),
      {
        recursive: true
      }
    );

    fs.copyFileSync(name, dir + name);
  }

  fs.writeFileSync(
    dir + 'files.json',
    JSON.stringify(Object.keys(data))
  );

  console.log('Backup created successfully');

  for (const name in data) {

    fs.writeFileSync(
      name,
      data[name],
      'utf8'
    );

    console.log('Updated:', name);
  }

  console.log('Repairs applied successfully');

} else {

  console.log('Ready - no files modified');

}