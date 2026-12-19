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

        
  const du = cents(e.mensualite);

  if (
    staff &&
    req.method === 'POST' &&
    req.body?.action === 'Tarif'
  ) {

    const price = cents(req.body.amount);

    if (
      !(price > 0) ||
      du > 0 ||
      document ||
      req.body.year !== e.anneeScolaire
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

    return res.json({
      ok: true
    });
  }
  ;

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

        const anciens = await L.find({
          etudiant: e._id
        }).lean();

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

        const paiements = await P.find({
          etudiant: e._id,
          type: 'mensuel'
        }).lean();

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

        const info = { ...card,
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
          reason.length >= 3 &&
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
          return fail('Montant ou motif invalide');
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