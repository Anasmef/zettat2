

import React, {
  useState,
  useEffect
} from 'react';

import {
  api,
  dh
} from './paymentApi';

import exportExcel from './exportExcel';

export default function Grid({ current, busy, select }) {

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
      Math.ceil(rows.length / 50) - 1
    )
  );

  const total = x =>
    x.paid.reduce(
      (a, b) => a + b,
      0
    );

  const valid =
    rows.filter(x => !x.error);

  
  const excel = () => exportExcel({

    rows,
    months,
    state,
    total,
    list,
    E

  });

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
                  p * 50,
                  p * 50 + 50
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
              p * 50,
              p * 50 + 50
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
                Math.ceil(rows.length / 50)
              )}

            </span>

            <button

              disabled={
                (p + 1) * 50 >= rows.length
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
