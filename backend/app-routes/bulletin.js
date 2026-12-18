
exports.post1441 = function({ app, authProfesseur, Etudiant, Bulletin }){
app.post('/api/bulletin/creer', authProfesseur, async (req, res) => {
  try {
    const { etudiantId, cours, matiere, niveau, semestre, anneeScolaire, nombreControles } = req.body;

    if (!etudiantId || !cours || !matiere || !niveau || !nombreControles) {
      return res.status(400).json({ message: 'Données manquantes' });
    }

    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // Créer contrôles vides
    const controles = Array.from({ length: nombreControles }, (_, i) => ({
      numero: i + 1,
      note: 0
    }));

    const bulletin = new Bulletin({
      etudiant: etudiantId,
      professeur: req.professeurId,
      cours,
      matiere,
      niveau,
      semestre: semestre || 'Premier semestre',
      anneeScolaire: anneeScolaire || '2025/2026',
      controles
    });

    await bulletin.save();
    await bulletin.populate('etudiant', 'nomComplet codeMassar dateNaissance');

    res.status(201).json({ message: 'Bulletin créé', bulletin });
  } catch (err) {
    console.error('Erreur création bulletin:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.put1482 = function({ app, authProfesseur, Bulletin }){
app.put('/api/bulletin/:bulletinId/controle/:numeroControle', authProfesseur, async (req, res) => {
  try {
    const { bulletinId, numeroControle } = req.params;
    const { note } = req.body;

    if (note < 0 || note > 20) {
      return res.status(400).json({ message: 'Note doit être entre 0 et 20' });
    }

    const bulletin = await Bulletin.findById(bulletinId);
    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    const controle = bulletin.controles.find(c => c.numero === parseInt(numeroControle));
    if (controle) {
      controle.note = note;
    }

    await bulletin.save();
    res.json({ message: 'Note mise à jour', bulletin });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.put1509 = function({ app, authProfesseur, Bulletin }){
app.put('/api/bulletin/:bulletinId/activites', authProfesseur, async (req, res) => {
  try {
    const { bulletinId } = req.params;
    const { activitesIntegrees } = req.body;

    if (activitesIntegrees < 0 || activitesIntegrees > 20) {
      return res.status(400).json({ message: 'Note doit être entre 0 et 20' });
    }

    const bulletin = await Bulletin.findById(bulletinId);
    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    bulletin.activitesIntegrees = activitesIntegrees;
    await bulletin.save();

    res.json({ message: 'Activités mises à jour', bulletin });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.put1533 = function({ app, authProfesseur, Bulletin }){
app.put('/api/bulletin/:bulletinId/infos', authProfesseur, async (req, res) => {
  try {
    const { bulletinId } = req.params;
    const { nombreAbsences, observations } = req.body;

    const bulletin = await Bulletin.findById(bulletinId);
    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    if (nombreAbsences !== undefined) bulletin.nombreAbsences = nombreAbsences;
    if (observations !== undefined) bulletin.observations = observations;

    await bulletin.save();
    res.json({ message: 'Infos mises à jour', bulletin });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.put1554 = function({ app, authProfesseur, Bulletin }){
app.put('/api/bulletin/:bulletinId/signer', authProfesseur, async (req, res) => {
  try {
    const { bulletinId } = req.params;

    const bulletin = await Bulletin.findById(bulletinId);
    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    bulletin.signe = true;
    bulletin.dateSignature = new Date();
    await bulletin.save();

    res.json({ message: 'Bulletin signé', bulletin });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get1574 = function({ app, authProfesseur, Bulletin }){
app.get('/api/bulletin/mes-bulletins', authProfesseur, async (req, res) => {
  try {
    const { semestre, anneeScolaire } = req.query;

    const bulletins = await Bulletin.find({
      professeur: req.professeurId,
      semestre: semestre || 'Premier semestre',
      anneeScolaire: anneeScolaire || '2025/2026'
    })
      .populate('etudiant', 'nomComplet codeMassar dateNaissance cin niveau')
      .sort({ 'etudiant.nomComplet': 1 });

    res.json(bulletins);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get1594 = function({ app, authAdmin, Bulletin }){
app.get('/api/bulletin/tous', authAdmin, async (req, res) => {
  try {
    const { matiere, niveau, semestre, anneeScolaire, professeur } = req.query;

    const filter = {};
    if (matiere) filter.matiere = matiere;
    if (niveau) filter.niveau = niveau;
    if (semestre) filter.semestre = semestre;
    if (anneeScolaire) filter.anneeScolaire = anneeScolaire;

    const bulletins = await Bulletin.find(filter)
      .populate('etudiant', 'nomComplet codeMassar cin dateNaissance niveau')
      .populate('professeur', 'nom matiere')
      .sort({ 'etudiant.nomComplet': 1 });

    // Filtrer par professeur si nécessaire
    const filtered = professeur 
      ? bulletins.filter(b => b.professeur?.nom === professeur)
      : bulletins;

    res.json(filtered);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}
