
exports.get8170 = function({ app, authAdmin, ListeNoire }){
app.get('/api/liste-noire', authAdmin, async (req, res) => {
  try {
    const { statut, gravite, niveau, cours, anneeScolaire } = req.query;
    
    let filter = {};
    
    if (statut) filter.statut = statut;
    if (gravite) filter.gravite = gravite;
    if (niveau) filter.niveau = niveau;
    if (cours) filter.cours = cours;
    if (anneeScolaire) filter.anneeScolaire = anneeScolaire;
    
    const cas = await ListeNoire.find(filter)
      .populate('etudiant', 'nomComplet email telephoneEtudiant image niveau cours')
      .populate('ajoutePar', 'nom prenom')
      .populate('resoluPar', 'nom prenom')
      .sort({ dateAjout: -1 });
    
    res.json(cas);
  } catch (err) {
    console.error('Erreur récupération liste noire:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get8196 = function({ app, authAdmin, ListeNoire }){
app.get('/api/liste-noire/:id', authAdmin, async (req, res) => {
  try {
    const cas = await ListeNoire.findById(req.params.id)
      .populate('etudiant')
      .populate('ajoutePar', 'nom prenom')
      .populate('resoluPar', 'nom prenom')
      .populate('observations.ajoutePar', 'nom prenom');
    
    if (!cas) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    
    res.json(cas);
  } catch (err) {
    console.error('Erreur récupération cas:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.post8216 = function({ app, authAdmin, Etudiant, ListeNoire }){
app.post('/api/liste-noire', authAdmin, async (req, res) => {
  try {
    const {
      etudiantId,
      motif,
      description,
      gravite,
      sanction,
      nombreAbsences,
      nombreRetards,
      nombreRapports,
      dateInfraction,
      anneeScolaire
    } = req.body;
    
    // Validation
    if (!etudiantId || !motif || !description) {
      return res.status(400).json({ 
        message: 'Étudiant, motif et description sont obligatoires' 
      });
    }
    
    // Vérifier si l'étudiant existe
    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }
    
    // Vérifier si déjà en liste noire active
    const dejaDansListeNoire = await ListeNoire.findOne({
      etudiant: etudiantId,
      statut: { $in: ['actif', 'en_cours'] }
    });
    
    if (dejaDansListeNoire) {
      return res.status(400).json({ 
        message: 'Cet étudiant est déjà dans la liste noire active' 
      });
    }
    
    // Créer le cas
    const nouveauCas = new ListeNoire({
      etudiant: etudiantId,
      nomComplet: etudiant.nomComplet,
      niveau: etudiant.niveau,
      cours: etudiant.cours,
      email: etudiant.email,
      telephoneEtudiant: etudiant.telephoneEtudiant,
      motif,
      description,
      gravite: gravite || 'moyen',
      sanction: sanction || 'avertissement',
      nombreAbsences: nombreAbsences || 0,
      nombreRetards: nombreRetards || 0,
      nombreRapports: nombreRapports || 0,
      dateInfraction: dateInfraction || new Date(),
      ajoutePar: req.adminId,
      anneeScolaire: anneeScolaire || '2025/2026'
    });
    
    await nouveauCas.save();
    
    // Peupler les références
    await nouveauCas.populate('etudiant', 'nomComplet email telephoneEtudiant image');
    await nouveauCas.populate('ajoutePar', 'nom prenom');
    
    res.status(201).json({
      message: 'Étudiant ajouté à la liste noire avec succès',
      cas: nouveauCas
    });
    
  } catch (err) {
    console.error('Erreur ajout liste noire:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.put8294 = function({ app, authAdmin, ListeNoire }){
app.put('/api/liste-noire/:id', authAdmin, async (req, res) => {
  try {
    const {
      motif,
      description,
      gravite,
      sanction,
      nombreAbsences,
      nombreRetards,
      nombreRapports,
      statut,
      parentsInformes
    } = req.body;
    
    const cas = await ListeNoire.findById(req.params.id);
    
    if (!cas) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    
    // Mise à jour des champs
    if (motif) cas.motif = motif;
    if (description) cas.description = description;
    if (gravite) cas.gravite = gravite;
    if (sanction) cas.sanction = sanction;
    if (nombreAbsences !== undefined) cas.nombreAbsences = nombreAbsences;
    if (nombreRetards !== undefined) cas.nombreRetards = nombreRetards;
    if (nombreRapports !== undefined) cas.nombreRapports = nombreRapports;
    if (statut) cas.statut = statut;
    if (parentsInformes !== undefined) {
      cas.parentsInformes = parentsInformes;
      if (parentsInformes) cas.dateInformationParents = new Date();
    }
    
    await cas.save();
    
    await cas.populate('etudiant', 'nomComplet email telephoneEtudiant image');
    await cas.populate('ajoutePar', 'nom prenom');
    
    res.json({
      message: 'Cas modifié avec succès',
      cas
    });
    
  } catch (err) {
    console.error('Erreur modification cas:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.patch8346 = function({ app, authAdmin, ListeNoire }){
app.patch('/api/liste-noire/:id/resoudre', authAdmin, async (req, res) => {
  try {
    const { noteResolution } = req.body;
    
    const cas = await ListeNoire.findById(req.params.id);
    
    if (!cas) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    
    await cas.resoudre(noteResolution, req.adminId);
    
    await cas.populate('etudiant', 'nomComplet email telephoneEtudiant image');
    await cas.populate('resoluPar', 'nom prenom');
    
    res.json({
      message: 'Cas résolu avec succès',
      cas
    });
    
  } catch (err) {
    console.error('Erreur résolution cas:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.post8373 = function({ app, authAdmin, ListeNoire }){
app.post('/api/liste-noire/:id/observation', authAdmin, async (req, res) => {
  try {
    const { texte } = req.body;
    
    if (!texte || texte.trim() === '') {
      return res.status(400).json({ message: 'Le texte de l\'observation est obligatoire' });
    }
    
    const cas = await ListeNoire.findById(req.params.id);
    
    if (!cas) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    
    await cas.ajouterObservation(texte, req.adminId);
    
    await cas.populate('observations.ajoutePar', 'nom prenom');
    
    res.json({
      message: 'Observation ajoutée avec succès',
      cas
    });
    
  } catch (err) {
    console.error('Erreur ajout observation:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.delete8403 = function({ app, authAdmin, ListeNoire }){
app.delete('/api/liste-noire/:id', authAdmin, async (req, res) => {
  try {
    const cas = await ListeNoire.findById(req.params.id);
    
    if (!cas) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    
    // Au lieu de supprimer, on archive
    cas.statut = 'archive';
    await cas.save();
    
    res.json({
      message: 'Cas archivé avec succès'
    });
    
  } catch (err) {
    console.error('Erreur suppression cas:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get8426 = function({ app, authAdmin, ListeNoire }){
app.get('/api/liste-noire/stats/general', authAdmin, async (req, res) => {
  try {
    const { anneeScolaire } = req.query;
    
    let filter = {};
    if (anneeScolaire) filter.anneeScolaire = anneeScolaire;
    
    const stats = await ListeNoire.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalCas: { $sum: 1 },
          casActifs: { 
            $sum: { $cond: [{ $eq: ['$statut', 'actif'] }, 1, 0] } 
          },
          casResolus: { 
            $sum: { $cond: [{ $eq: ['$statut', 'resolu'] }, 1, 0] } 
          },
          casGraves: { 
            $sum: { $cond: [{ $eq: ['$gravite', 'grave'] }, 1, 0] } 
          },
          casTresGraves: { 
            $sum: { $cond: [{ $eq: ['$gravite', 'tres_grave'] }, 1, 0] } 
          },
          totalAbsences: { $sum: '$nombreAbsences' },
          totalRetards: { $sum: '$nombreRetards' },
          totalRapports: { $sum: '$nombreRapports' }
        }
      }
    ]);
    
    // Stats par motif
    const statsParMotif = await ListeNoire.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$motif',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    // Stats par niveau
    const statsParNiveau = await ListeNoire.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$niveau',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    res.json({
      general: stats[0] || {
        totalCas: 0,
        casActifs: 0,
        casResolus: 0,
        casGraves: 0,
        casTresGraves: 0,
        totalAbsences: 0,
        totalRetards: 0,
        totalRapports: 0
      },
      parMotif: statsParMotif,
      parNiveau: statsParNiveau
    });
    
  } catch (err) {
    console.error('Erreur stats liste noire:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get8504 = function({ app, authAdmin, ListeNoire }){
app.get('/api/liste-noire/etudiant/:etudiantId/check', authAdmin, async (req, res) => {
  try {
    const cas = await ListeNoire.findOne({
      etudiant: req.params.etudiantId,
      statut: { $in: ['actif', 'en_cours'] }
    }).populate('etudiant', 'nomComplet');
    
    res.json({
      estListeNoire: !!cas,
      cas: cas || null
    });
    
  } catch (err) {
    console.error('Erreur vérification liste noire:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}
