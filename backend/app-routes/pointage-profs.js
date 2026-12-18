
exports.post12364 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur, PointageProf, COOLDOWN_POINTAGE_MS }){
app.post('/api/pointage-profs/scan', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { professeurId } = req.body;

    if (!professeurId) {
      return res.status(400).json({ error: 'professeurId manquant' });
    }

    const professeur = await Professeur.findById(professeurId.trim());
    if (!professeur) {
      return res.status(404).json({ error: 'Professeur introuvable' });
    }

    const maintenant = new Date();
    const aujourdhui = maintenant.toISOString().slice(0, 10); // "YYYY-MM-DD"

    // ✅ On cherche le DERNIER pointage de ce professeur, tous jours confondus
    // (utile si le scan a lieu juste après minuit par exemple)
    const dernierPointage = await PointageProf.findOne({ professeur: professeur._id })
      .sort({ heureArrivee: -1 });

    if (dernierPointage) {
      const diffMs = maintenant - new Date(dernierPointage.heureArrivee);

      if (diffMs < COOLDOWN_POINTAGE_MS) {
        // Trop tôt pour un nouveau scan -> on informe sans créer de doublon
        const minutesRestantes = Math.ceil((COOLDOWN_POINTAGE_MS - diffMs) / 60000);

        return res.json({
          message: `Déjà pointé récemment, réessayez dans ${minutesRestantes} min`,
          dejaScanne: true,
          professeur: { nomComplet: professeur.nom, matiere: professeur.matiere },
          heureArrivee: dernierPointage.heureArrivee, // dernier pointage connu
          minutesRestantes
        });
      }
    }

    // ✅ Plus d'une heure depuis le dernier scan (ou aucun scan avant) -> on enregistre
    const pointage = await PointageProf.create({
      professeur: professeur._id,
      date: aujourdhui,
      heureArrivee: maintenant
    });

    console.log('✅ Pointage enregistré:', professeur.nom, '-', maintenant.toLocaleTimeString('fr-FR'));

    res.json({
      message: 'Pointage enregistré avec succès',
      dejaScanne: false,
      professeur: { nomComplet: professeur.nom, matiere: professeur.matiere },
      heureArrivee: pointage.heureArrivee
    });

  } catch (err) {
    console.error('❌ Erreur pointage scan:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get12425 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur, PointageProf }){
app.get('/api/pointage-profs/jour/:date', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const dateJour = req.params.date; // "YYYY-MM-DD"

    const professeurs = await Professeur.find({ actif: true })
      .select('nom matiere')
      .sort({ nom: 1 });

    // ✅ Tous les pointages du jour, triés par heure croissante
    const pointages = await PointageProf.find({ date: dateJour }).sort({ heureArrivee: 1 });

    // ✅ Regroupe les pointages par professeur (un prof peut en avoir plusieurs : matin, soir...)
    const pointagesParProf = {};
    pointages.forEach(p => {
      const key = p.professeur.toString();
      if (!pointagesParProf[key]) pointagesParProf[key] = [];
      pointagesParProf[key].push(p.heureArrivee);
    });

    const resultat = professeurs.map(prof => {
      const heures = pointagesParProf[prof._id.toString()] || [];
      return {
        _id: prof._id,
        nomComplet: prof.nom,
        matiere: prof.matiere,
        heures,                                  // ✅ tableau de TOUTES les heures scannées ce jour-là
        heureArrivee: heures[0] || null,          // premier passage (compat. avec l'existant)
        dernierPointage: heures[heures.length - 1] || null, // dernier passage du jour
        nombrePointages: heures.length,
        present: heures.length > 0
      };
    });

    // Trier: presents en premier (par heure du premier pointage), puis absents par nom
    resultat.sort((a, b) => {
      if (a.present && !b.present) return -1;
      if (!a.present && b.present) return 1;
      if (a.present && b.present) return new Date(a.heureArrivee) - new Date(b.heureArrivee);
      return a.nomComplet.localeCompare(b.nomComplet, 'fr');
    });

    res.json(resultat);

  } catch (err) {
    console.error('❌ Erreur tableau pointage:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get12475 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur, PointageProf }){
app.get('/api/pointage-profs/mois/:anneeMois', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const anneeMois = req.params.anneeMois; // "YYYY-MM"

    const professeurs = await Professeur.find({ actif: true })
      .select('nom matiere')
      .sort({ nom: 1 });

    // ✅ Tous les pointages dont le champ "date" commence par "YYYY-MM"
    const pointages = await PointageProf.find({
      date: { $regex: `^${anneeMois}` }
    }).sort({ date: 1, heureArrivee: 1 });

    // Regroupe par professeur, puis par jour : { profId: { "2026-09-01": [heure1, heure2], ... } }
    const parProf = {};
    pointages.forEach(p => {
      const profKey = p.professeur.toString();
      if (!parProf[profKey]) parProf[profKey] = {};
      if (!parProf[profKey][p.date]) parProf[profKey][p.date] = [];
      parProf[profKey][p.date].push(p.heureArrivee);
    });

    const resultat = professeurs.map(prof => ({
      _id: prof._id,
      nomComplet: prof.nom,
      matiere: prof.matiere,
      jours: parProf[prof._id.toString()] || {} // { "2026-09-01": [Date, Date], ... }
    }));

    res.json({ anneeMois, professeurs: resultat });

  } catch (err) {
    console.error('❌ Erreur export mois pointage:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get12513 = function({ app, authAdminOrInscripteurOrPaiementManager, PointageProf }){
app.get('/api/pointage-profs/periode', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { debut, fin } = req.query;

    if (!debut || !fin) {
      return res.status(400).json({ error: 'Paramètres debut et fin requis (format YYYY-MM-DD)' });
    }

    const pointages = await PointageProf.find({
      date: { $gte: debut, $lte: fin }
    })
      .populate('professeur', 'nom matiere')
      .sort({ date: 1, heureArrivee: 1 });

    const resultat = pointages
      .filter(p => p.professeur) // ignore si le professeur a été supprimé
      .map(p => ({
        date: p.date,
        nomComplet: p.professeur.nom,
        matiere: p.professeur.matiere,
        heureArrivee: p.heureArrivee
      }));

    res.json(resultat);

  } catch (err) {
    console.error('❌ Erreur récupération pointages période:', err);
    res.status(500).json({ error: err.message });
  }
});
}
