module.exports=function install(app, db, E, P, L, auth, student) {

  const cents = value => {
    if (!/^\d{1,8}([.,]\d{1,2})?$/.test(String(value))) {
      return NaN;
    }

    return Math.round(
      Number(String(value).replace(',', '.')) * 100
    );
  };

  // Désactiver les anciennes écritures
  // sans supprimer les anciennes données.

  
  function guardFinance(req, res, next) {

    if (req.method === 'OPTIONS') {
      return next();
    }

    return auth(req, res, () => {

      if (

        !req.user?._id ||

        ![
          'admin',
          'inscripteur'
        ].includes(req.userRole)

      ) {

        return res.status(403).json({

          message:
            'Accès financier refusé'

        });

      }

      next();

    });

  }

  app.use(

    [

      '/api/badge',

      '/api/badge-grid',

      '/api/paiements',

      '/api/paiements-mensuels',

      '/api/paiement-manager',

      '/api/etudiants/:id/finance',

      '/api/etudiants/:id/frais-inscription'

    ],

    guardFinance

  );

  app.use(
    ['/api/paiements', '/api/paiements-mensuels'],
    (req, res, next) => {

      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
      }

      return res.status(409).json({
        message: 'Utilisez Paiements par badge'
      });
    }
  );

  
function calc(e, record, legacy, monthly) {

  const year =
    e.anneeScolaire;

  const start =
    Number(
      e.anneeScolaire.slice(0, 4)
    );

  const document = record;

  const journal =
    record?.journal || [];

  const du = record?.override
    ? record.du
    : cents(e.mensualite);

  const rows = Array.from(
          { length: 10 },
          (_, i) => ({
            mois:
              (i < 4 ? start : start + 1) +
              '-' +
              String((i + 8) % 12 + 1).padStart(2, '0'),
            paye: 0
          })
        );

        let erreur =
          !(du > 0) ||
          (document && document.du !== du)
            ? 'Mensualité à vérifier à l’inscription'
            : '';

        // Vérification des anciens paiements
        // qui ne disposent pas d'une répartition précise.

        const anciens=legacy;

        for (const p of anciens) {

          const date = new Date(p.moisDebut);

          const k =
            date.getUTCFullYear() * 12 +
            date.getUTCMonth();

          if (
            !p.moisDebut ||
            !Number.isFinite(k) ||
            !(p.nombreMois > 0) ||
            (
              k < start * 12 + 18 &&
              k + Number(p.nombreMois) > start * 12 + 8
            )
          ) {
            erreur = 'Ancien paiement à rapprocher';
          }
        }

        // Lecture des mensualités existantes.

        const paiements = monthly;

        for (const p of paiements) {

          if (
            p.anneeScolaire === year &&
            !p.moisConcernes?.length
          ) {
            erreur = 'Mois manquant';
          }

          for (const m of p.moisConcernes || []) {

            const row = rows.find(
              x => x.mois === m.mois
            );

            if (!row) {
              if (p.anneeScolaire === year) {
                erreur = 'Mois incohérent';
              }
              continue;
            }

            if (p.anneeScolaire !== year) {
              erreur = 'Année incohérente';
              continue;
            }

            if (
              p.typePaiement === 'Chèque' &&
              p.statutCheque !== 'Encaissé'
            ) {
              if (
                !['Rejeté', 'Expiré'].includes(
                  p.statutCheque
                )
              ) {
                erreur = 'Chèque à vérifier';
              }

              continue;
            }

            row.paye += cents(m.montantPaye);
          }
        }

        // Calcul du solde.

        for (const row of rows) {

          for (const event of journal) {
            if (event.mois === row.mois) {
              row.paye += event.delta;
            }
          }

          row.reste = du - row.paye;

          if (
            !Number.isSafeInteger(row.paye) ||
            row.paye < 0 ||
            row.reste < 0
          ) {
            erreur = 'Historique à vérifier';
          }

          row.statut =
            row.reste === 0 ? 'Payé' : 'En cours';
        }

        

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
          /^\d{4}\/\d{4}$/.test(year) &&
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


app.get(
  '/api/badge-students',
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
        'inscripteur',
        'paiement_manager'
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

      const years = await E.distinct(
        'anneeScolaire',
        filter
      );

      const year = years

        .filter(y =>

          typeof y === 'string' &&

          /^\d{4}[-/]\d{4}$/.test(y) &&

          +y.slice(5) ===
          +y.slice(0, 4) + 1

        )

        .map(y =>
          y.replace('-', '/')
        )

        .sort()

        .pop();

      if (!year) {

        return res.json({
          year: '',
          items: []
        });
      }

      const items = await E.find({

        ...filter,

        anneeScolaire: {

          $in: [
            year,
            year.replace('/', '-')
          ]

        }

      })

      .select(
        'nomComplet niveau image cin codeMassar autorise anneeScolaire'
      )

      .sort({
        nomComplet: 1
      })

      .lean();

      res.json({
        year,
        items
      });

    } catch (error) {

      console.error(
        'Badge students error',
        error.name
      );

      res.status(500).json({
        message: 'Liste indisponible'
      });

    }

  }
);

function handler(staff) {

    return async (req, res) => {

      if (global.maintenanceMode) {
        return res.sendStatus(503);
      }

      res.set('Cache-Control', 'private, no-store');

      const fail = (message, status = 400) =>
        res.status(status).json({ message });

      try {

        if (
          staff &&
          (
            !req.user?._id ||
            ![
              'admin',
              'paiement_manager',
              'inscripteur'
            ].includes(req.userRole)
          )
        ) {
          return fail('Accès refusé', 403);
        }

        const id = String(
          req.etudiantId || req.params.id || ''
        ).trim();

        const hex = /^[a-f\d]{24}$/i.test(id);

        if (
          !hex &&
          (
            !staff ||
            req.method === 'POST' ||
            !id ||
            id.length > 50
          )
        ) {
          return fail('Badge invalide');
        }

        const list = await E.find(
          hex ? { _id: id } : { codeMassar: id }
        ).limit(2).lean();

        if (list.length !== 1) {
          return fail(
            'Élève introuvable ou code ambigu',
            404
          );
        }

        const e = list[0];

        const {
          nomComplet,
          niveau,
          image,
          anneeScolaire: year,
          actif,
          autorise
        } = e;

        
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

  const start = Number(year?.slice(0, 4));

        if (
          !/^\d{4}\/\d{4}$/.test(year) ||
          year !== start + '/' + (start + 1)
        ) {
          return staff
    ? fail('Année scolaire à vérifier', 409)
    : res.json({
        ...card,
        mois: []
      });
        }

        const key = e._id + ':' + year;

        const collection =
          db.connection.collection('badge_v1');

        const document = await collection.findOne({
          _id: key
        });

        const version = document?.v || 0;
        const journal = document?.journal || [];

        
  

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
    document,
    legacy,
    monthly
  );

if (
  staff &&
  req.method === 'POST' &&
  req.body?.action === 'Tarif'
) {

  const b = req.body;

  const n = cents(b.amount);

  const reason =
    String(b.reason || '').trim();

  if (
    !(n > 0) ||
    n === du ||
    reason.length > 200
  ) {

    return fail(
      'Vérifiez le tarif'
    );
  }

  if (
    b.year !== e.anneeScolaire ||
    b.v !== version ||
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
      ...document,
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
      req.user._id
    ),

    role: req.userRole,

    reason,

    avant: du || 0,

    apres: n

  };

  const w = await collection.updateOne(

    {
      _id: key,
      v: version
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
      upsert: version === 0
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

  return res.json({
    ok: true
  });

}

const info={...(staff?{tarifs:document?.tarifs||[]}:{}), ...card,
          nomComplet,
          niveau,
          image,
          anneeScolaire: year,
          actif,
          autorise
        };

        // API publique sans données financières.

        if (!staff) {
          return res.json({
            ...info,
            mois: erreur
              ? []
              : rows.map(({ mois, statut }) => ({
                  mois,
                  statut
                }))
          });
        }

        // Consultation administration.

        if (req.method !== 'POST') {
          return res.json({
            ...info,
            id: e._id,
            codeMassar: e.codeMassar,
            du,
            v: version,
            journal,
            mois: rows,
            erreur
          });
        }

        if (erreur) {
          return fail(erreur, 409);
        }

        const body = req.body || {};

        const row = rows.find(
          x => x.mois === body.mois
        );

        if (
          !row ||
          body.v !== version ||
          body.year !== year ||
          body.du !== du ||
          body.before !== row.paye
        ) {
          return fail(
            'Actualisez la fiche avant de continuer',
            409
          );
        }

        const montant = cents(body.amount);

        const reason = String(
          body.reason || ''
        ).trim();

        let delta;

        if (body.action === 'Valider') {

          delta = row.reste;

        } else if (body.action === 'En cours') {

          delta = montant;

        } else if (
          body.action === 'Modifier' &&
          reason.length <= 250
        ) {

          delta = montant - row.paye;
        }

        if (
          !Number.isSafeInteger(delta) ||
          !delta ||
          delta > row.reste ||
          delta < -row.paye
        ) {
          return fail('Montant invalide');
        }

        const event = {
          mois: row.mois,
          delta,
          action: body.action,
          reason: reason.slice(0, 250),
          date: new Date(),
          role: req.userRole,
          by: String(req.user._id)
        };

        // Protection contre les doubles clics
        // et les modifications simultanées.

        const result = await collection.updateOne(
          {
            _id: key,
            v: version
          },
          {
            $setOnInsert: { du },
            $inc: { v: 1 },
            $push: { journal: event }
          },
          {
            upsert: version === 0
          }
        );

        if (
          !result.modifiedCount &&
          !result.upsertedCount
        ) {
          return fail('Actualisez la fiche', 409);
        }

        return res.json({ ok: true });

      } catch (err) {

        if (err.code === 11000) {
          return fail('Actualisez la fiche', 409);
        }

        console.error('Badge', err.name, err.code);

        return fail(
          'Vérifiez l’historique avant de réessayer',
          500
        );
      }
    };
  }

  app.get(
    [
      '/api/etudiants/public/:id',
      '/etudiant/:id',
      '/public/:id'
    ],
    handler(false)
  );

  app.get(
    '/api/etudiant/paiements',
    student,
    handler(false)
  );

  app.get(
    '/api/badge/:id',
    auth,
    handler(true)
  );

  app.post(
    '/api/badge/:id',
    auth,
    handler(true)
  );
}