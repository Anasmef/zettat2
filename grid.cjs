const fs = require('fs');

const B = 'backend/badge.js';
const F = 'frontend/src/pages/BadgeV1.js';

const dir = 'backup-grid/';

const read = file =>
  fs.readFileSync(file, 'utf8');

// ======================================
// ROLLBACK
// ======================================

if (process.argv[2] === 'rollback') {

  for (const file of [B, F]) {
    if (!fs.existsSync(dir + file)) {
      throw Error('Backup missing: ' + file);
    }
  }

  for (const file of [B, F]) {
    fs.copyFileSync(dir + file, file);
  }

  console.log('Original files restored');
  console.log('Database unchanged');

  process.exit();
}

let s = read(B);

function fix(search, replacement) {

  const result = s.replace(
    search,
    replacement
  );

  if (result === s) {
    throw Error(
      'Incompatible: ' + search
    );
  }

  s = result;
}

if (s.includes('badge-grid')) {
  throw Error('Grid already installed');
}

// ======================================
// DETECTER LA VERSION DU BACKEND
// ======================================

const full =
  s.includes('const start =') ||
  s.includes('const start=');

const q = full ? 'req' : 'q';
const r = full ? 'res' : 'r';

const doc = full
  ? 'document'
  : 'doc';

const col = full
  ? 'collection'
  : 'col';

const v = full
  ? 'version'
  : 'v';

const i = s.indexOf('const du');

const k = s.search(
  /const rows\s*=/
);

const j = s.search(
  /const info\s*=/
);

if (
  i < 0 ||
  k < i ||
  j < k ||
  !s.slice(i, k).includes('Tarif')
) {
  throw Error(
    'Check previous badge and repair installation'
  );
}

// ======================================
// REUTILISER LE CALCUL EXISTANT
// ======================================

let core = s.slice(k, j)

  .replace(
    /const (anciens|old)\s*=\s*await L\.find[\s\S]*?\.lean\(\)/,
    'const $1=legacy'
  )

  .replace(
    /await P\.find[\s\S]*?\.lean\(\)/,
    'monthly'
  );

if (
  core.includes('await') ||
  !core.includes('legacy') ||
  !core.includes('monthly')
) {
  throw Error(
    'Ledger compatibility problem'
  );
}

// ======================================
// MODIFICATION DU TARIF
// ======================================

s = s.slice(0, i) + `

const [legacy, monthly] =
  await Promise.all([

    L.find({
      etudiant: e._id
    }).lean(),

    P.find({
      etudiant: e._id,
      type: 'mensuel'
    }).lean()

  ]);

const { rows, du, erreur } =
  calc(
    e,
    ${doc},
    legacy,
    monthly
  );

if (
  staff &&
  ${q}.method === 'POST' &&
  ${q}.body?.action === 'Tarif'
) {

  const b = ${q}.body;

  const n = cents(b.amount);

  const reason =
    String(b.reason || '').trim();

  if (
    !(n > 0) ||
    n === du ||
    reason.length < 3 ||
    reason.length > 200
  ) {

    return fail(
      'Vérifiez le tarif et le motif'
    );
  }

  if (
    b.year !== e.anneeScolaire ||
    b.v !== ${v} ||
    b.before !== (du || 0)
  ) {

    return fail(
      'Rechargez la fiche',
      409
    );
  }

  const simulation = calc(

    e,

    {
      ...${doc},
      du: n,
      override: true
    },

    legacy,
    monthly
  );

  if (simulation.erreur) {

    return fail(
      'Historique ambigu ou montant versé supérieur au tarif',
      409
    );

  }

  const log = {

    action: 'Tarif',

    date: new Date(),

    by: String(
      ${q}.user._id
    ),

    role: ${q}.userRole,

    reason,

    avant: du || 0,

    apres: n

  };

  const w = await ${col}.updateOne(

    {
      _id: key,
      v: ${v}
    },

    {
      $set: {
        du: n,
        override: true
      },

      $inc: {
        v: 1
      },

      $push: {
        tarifs: log
      }
    },

    {
      upsert: ${v} === 0
    }
  );

  if (
    !w.modifiedCount &&
    !w.upsertedCount
  ) {

    return fail(
      'Rechargez la fiche',
      409
    );
  }

  return ${r}.json({
    ok: true
  });

}

` + s.slice(j);

// Historique des tarifs réservé au personnel.

fix(
  /const info\s*=\s*\{/,

  'const info={...(staff?{tarifs:' +
  doc +
  '?.tarifs||[]}:{}),'
);

console.log('Tarif modification OK');

// ======================================
// TABLEAU GENERAL BACKEND
// ======================================

fix(

  /function handler\s*\(staff\)/,

  `
function calc(e, record, legacy, monthly) {

  const ${full ? 'year' : 'y'} =
    e.anneeScolaire;

  const ${full ? 'start' : 'a'} =
    Number(
      e.anneeScolaire.slice(0, 4)
    );

  const ${doc} = record;

  const journal =
    record?.journal || [];

  const du = record?.override
    ? record.du
    : cents(e.mensualite);

  ${core}

  return {
    rows,
    du,
    erreur
  };

}

app.get(
  '/api/badge-grid',
  auth,

  async (req, res) => {

    res.set(
      'Cache-Control',
      'private, no-store'
    );

    if (global.maintenanceMode) {
      return res.sendStatus(503);
    }

    if (
      !req.user?._id ||
      ![
        'admin',
        'paiement_manager',
        'inscripteur'
      ].includes(req.userRole)
    ) {

      return res.sendStatus(403);
    }

    try {

      const filter = {
        hidden: {
          $ne: true
        }
      };

      const years = (

        await E.distinct(
          'anneeScolaire',
          filter
        )

      ).filter(

        year =>
          /^\\d{4}\\/\\d{4}$/.test(year) &&
          +year.slice(5) ===
          +year.slice(0, 4) + 1

      ).sort().reverse();

      const year =
        req.query.year || years[0];

      if (!year) {

        return res.json({
          years,
          items: []
        });
      }

      if (!years.includes(year)) {
        return res.sendStatus(400);
      }

      const students = await E.find({

        ...filter,

        anneeScolaire: year

      })

      .select(
        'nomComplet codeMassar niveau mensualite anneeScolaire'
      )

      .sort({
        nomComplet: 1
      })

      .lean();

      const items = [];

      for (
        let i = 0;
        i < students.length;
        i += 200
      ) {

        const batch =
          students.slice(i, i + 200);

        const ids =
          batch.map(e => e._id);

        const etudiant = {
          $in: ids
        };

        const [docs, old, pay] =
          await Promise.all([

            db.connection
              .collection('badge_v1')

              .find({
                _id: {
                  $in: ids.map(
                    id => id + ':' + year
                  )
                }
              })

              .toArray(),

            L.find({ etudiant })

              .select(
                'etudiant moisDebut nombreMois'
              )

              .lean(),

            P.find({

              etudiant,

              type: 'mensuel'

            })

            .select(
              'etudiant anneeScolaire moisConcernes typePaiement statutCheque'
            )

            .lean()

          ]);

        for (const e of batch) {

          const id =
            String(e._id);

          const match = payment =>
            String(payment.etudiant) === id;

          const {
            du,
            rows,
            erreur
          } = calc(

            e,

            docs.find(
              t => t._id === id + ':' + year
            ),

            old.filter(match),

            pay.filter(match)

          );

          items.push({

            id,

            name: e.nomComplet,

            code: e.codeMassar,

            level: e.niveau,

            du,

            error: erreur,

            paid: erreur
              ? []
              : rows.map(m => m.paye)

          });
        }
      }

      return res.json({

        years,

        year,

        items

      });

    } catch (err) {

      console.error(
        'Badge grid error',
        err.name
      );

      res.status(500).json({
        message: 'Liste indisponible'
      });

    }

  }
);

$&`
);

const server = s;

console.log('Backend grid OK');

// ======================================
// FRONTEND
// ======================================

s = read(F);

// ======================================
// MODIFICATION DU TARIF FRONTEND
// ======================================

fix(

  /async function price\([^)]*\)\s*\{[\s\S]*?(?=async function save)/,

  `
async function price(event) {

  event.preventDefault();

  const form =
    new FormData(event.currentTarget);

  const amount =
    form.get('tarif');

  const reason =
    form.get('motif');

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

`
);

fix(

  /\{!publicView\s*&&\s*!\(d.du\s*>\s*0\)\s*&&\s*\(?\s*<form[\s\S]*?<\/form>\s*\)?\}/,

  `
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

        <input
          required
          name="motif"
          minLength={3}
          maxLength={200}
          placeholder="Motif obligatoire"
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
  `
);

console.log('Frontend tarif OK');

// ======================================
// NAVIGATION DIRECTE VERS LE MOIS
// ======================================

fix(
  /<article key=\{x.mois\}/,

  '<article id={"month-"+x.mois} key={x.mois}'
);


fix(
  /<p\b(?=[^>]*role=["']alert["'])[^>]*>\s*\{msg\}/,
  block => block.replace(
    '<p',
    '<p id="ak-result"'
  )
);


fix(

  /<\/section>\s*<\/main>/,

  `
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
  </main>`
);

// ======================================
// TABLEAU GENERAL REACT
// ======================================

s += `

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

  const sums = valid.reduce(

    (a, x) => a + x.paid[month],

    0
  );

  const paidCount = valid.filter(

    x => state(x, month) === 'Payé'

  ).length;

  const remaining = valid.reduce(

    (a, x) => a + x.du,

    0

  ) - sums;

  // ====================================
  // EXPORT EXCEL
  // ====================================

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

      <style>{\`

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

      \`}</style>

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

          <div className="gridStats">

            <div className="gridStat">
              Élèves
              <strong>{rows.length}</strong>
            </div>

            <div className="gridStat green">
              Payés
              <strong>{paidCount}</strong>
            </div>

            <div className="gridStat orange">
              En cours
              <strong>
                {valid.length - paidCount}
              </strong>
            </div>

          </div>

          <div className="gridMoney">

            <div>

              Versé · {months[month]}

              <strong>{dh(sums)}</strong>

            </div>

            <div>

              Reste · {months[month]}

              <strong>
                {dh(remaining)}
              </strong>

            </div>

          </div>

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
`;

console.log('React grid prepared');
console.log('Excel export prepared');
console.log('Mobile design prepared');

// ======================================
// VALIDATION
// ======================================

const parser = require(
  require.resolve('@babel/parser', {
    paths: [
      process.cwd() + '/frontend'
    ]
  })
);

for (const source of [server, s]) {

  parser.parse(source, {

    sourceType: 'unambiguous',

    plugins: ['jsx']

  });

}

require.resolve('exceljs', {
  paths: [
    process.cwd() + '/frontend'
  ]
});

console.log('Backend syntax OK');
console.log('Frontend syntax OK');
console.log('ExcelJS OK');

// ======================================
// INSTALLATION
// ======================================

if (process.argv[2] === 'apply') {

  if (fs.existsSync(dir)) {
    throw Error(
      'Backup already exists'
    );
  }

  fs.mkdirSync(dir);

  for (const file of [B, F]) {

    fs.mkdirSync(

      require('path')
        .dirname(dir + file),

      {
        recursive: true
      }
    );

    fs.copyFileSync(
      file,
      dir + file
    );
  }

  console.log('Backup created successfully');

  fs.writeFileSync(B, server, 'utf8');

  fs.writeFileSync(F, s, 'utf8');

  console.log('Updated:', B);
  console.log('Updated:', F);

  console.log(
    'Payment grid installed successfully'
  );

} else {

  console.log(
    'Ready - no files modified'
  );

}