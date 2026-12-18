
exports.put1766 = function({ app, authAdmin, Reclamation, envoyerWhatsApp }){
app.put('/api/admin/reclamations/:id/valider', authAdmin, async (req, res) => {
  try {
    const reclamationId = req.params.id;
    
    // Récupérer la réclamation avec toutes les informations
    const reclamation = await Reclamation.findById(reclamationId)
      .populate([
        { path: 'professeur', select: 'nomComplet email' },
        { path: 'etudiant', select: 'nomComplet email niveau telephoneEtudiant telephonePere telephoneMere' }
      ]);

    if (!reclamation) {
      return res.status(404).json({ message: 'Réclamation non trouvée' });
    }

    // Mettre à jour le statut de la réclamation
    reclamation.statut = 'Validée';
    reclamation.dateTraitement = new Date();
    reclamation.adminTraitant = req.adminId;
    await reclamation.save();

    // Préparer le message WhatsApp
    const message = `🔔 RÉCLAMATION VALIDÉE

📚 École: Réclamation d'étudiant
👨‍🏫 Professeur: ${reclamation.professeur.nomComplet}
👤 Étudiant: ${reclamation.etudiant.nomComplet}
📖 Cours: ${reclamation.cours}
⚠️ Type: ${reclamation.typeReclamation}
🔥 Priorité: ${reclamation.priorite}
📅 Date incident: ${new Date(reclamation.dateIncident).toLocaleDateString('fr-FR')}

${reclamation.description ? `📝 Description: ${reclamation.description}` : ''}

✅ Cette réclamation a été validée par l'administration.`;

    // Envoyer le message WhatsApp au numéro spécifié
    const numeroDestination = '+212661079060';
    await envoyerWhatsApp(numeroDestination, message);

    res.json({
      message: 'Réclamation validée et notification WhatsApp envoyée avec succès',
      reclamation
    });

  } catch (err) {
    console.error('Erreur validation réclamation:', err);
    res.status(500).json({ 
      message: 'Erreur lors de la validation', 
      error: err.message 
    });
  }
});
}

exports.get4727 = function({ app, authAdmin, Professeur, Etudiant, Reclamation }){
app.get('/api/admin/reclamations', authAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    
    const { statut, priorite, cours, professeur, etudiant } = req.query;
    
    // Construire le filtre
    let filter = {};
    
    if (statut) filter.statut = statut;
    if (priorite) filter.priorite = priorite;
    if (cours) filter.cours = cours;
    
    if (professeur) {
      const professeurs = await Professeur.find({
        nomComplet: new RegExp(professeur, 'i')
      }).select('_id');
      filter.professeur = { $in: professeurs.map(p => p._id) };
    }
    
    if (etudiant) {
      const etudiants = await Etudiant.find({
        nomComplet: new RegExp(etudiant, 'i')
      }).select('_id');
      filter.etudiant = { $in: etudiants.map(e => e._id) };
    }

    const reclamations = await Reclamation.find(filter)
      .populate([
        { path: 'professeur', select: 'nomComplet email' },
        { path: 'etudiant', select: 'nomComplet email niveau image' },
        { path: 'adminTraitant', select: 'nomComplet email' }
      ])
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Reclamation.countDocuments(filter);
    
    // Statistiques globales
    const stats = await Reclamation.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          enAttente: { $sum: { $cond: [{ $eq: ['$statut', 'En attente'] }, 1, 0] } },
          enCours: { $sum: { $cond: [{ $eq: ['$statut', 'En cours de traitement'] }, 1, 0] } },
          resolues: { $sum: { $cond: [{ $eq: ['$statut', 'Résolue'] }, 1, 0] } },
          fermees: { $sum: { $cond: [{ $eq: ['$statut', 'Fermée'] }, 1, 0] } },
          urgentes: { $sum: { $cond: [{ $eq: ['$priorite', 'Urgente'] }, 1, 0] } }
        }
      }
    ]);

    res.json({
      reclamations,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total
      },
      stats: stats[0] || {
        total: 0, enAttente: 0, enCours: 0, 
        resolues: 0, fermees: 0, urgentes: 0
      }
    });

  } catch (err) {
    console.error('Erreur récupération réclamations admin:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get4806 = function({ app, authAdmin, Reclamation }){
app.get('/api/admin/reclamations/:id', authAdmin, async (req, res) => {
  try {
    const reclamation = await Reclamation.findById(req.params.id)
      .populate([
        { path: 'professeur', select: 'nomComplet email telephone' },
        { path: 'etudiant', select: 'nomComplet email niveau telephone image' },
        { path: 'adminTraitant', select: 'nomComplet email' }
      ]);

    if (!reclamation) {
      return res.status(404).json({ message: 'Réclamation non trouvée' });
    }

    res.json(reclamation);

  } catch (err) {
    console.error('Erreur récupération réclamation admin:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.put4831 = function({ app, authAdmin, Reclamation }){
app.put('/api/admin/reclamations/:id/traiter', authAdmin, async (req, res) => {
  try {
    const { statut, commentaireAdmin } = req.body;
    
    if (!statut) {
      return res.status(400).json({ message: 'Le statut est requis' });
    }

    const reclamation = await Reclamation.findById(req.params.id);
    if (!reclamation) {
      return res.status(404).json({ message: 'Réclamation non trouvée' });
    }

    reclamation.statut = statut;
    reclamation.commentaireAdmin = commentaireAdmin?.trim() || '';
    reclamation.adminTraitant = req.adminId;
    
    // La date de traitement sera mise automatiquement par le middleware pre-save
    await reclamation.save();

    await reclamation.populate([
      { path: 'professeur', select: 'nomComplet email' },
      { path: 'etudiant', select: 'nomComplet email niveau' },
      { path: 'adminTraitant', select: 'nomComplet email' }
    ]);

    res.json({
      message: 'Réclamation traitée avec succès',
      reclamation
    });

  } catch (err) {
    console.error('Erreur traitement réclamation:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.delete4872 = function({ app, authAdmin, Reclamation }){
app.delete('/api/admin/reclamations/:id', authAdmin, async (req, res) => {
  try {
    const reclamation = await Reclamation.findById(req.params.id);
    if (!reclamation) {
      return res.status(404).json({ message: 'Réclamation non trouvée' });
    }

    await Reclamation.findByIdAndDelete(req.params.id);

    res.json({ message: 'Réclamation supprimée avec succès' });

  } catch (err) {
    console.error('Erreur suppression réclamation:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get4893 = function({ app, authAdmin, Reclamation }){
app.get('/api/admin/reclamations/stats/detailed', authAdmin, async (req, res) => {
  try {
    const stats = await Promise.all([
      // Stats par statut
      Reclamation.aggregate([
        { $group: { _id: '$statut', count: { $sum: 1 } } }
      ]),
      
      // Stats par priorité
      Reclamation.aggregate([
        { $group: { _id: '$priorite', count: { $sum: 1 } } }
      ]),
      
      // Stats par type de réclamation
      Reclamation.aggregate([
        { $group: { _id: '$typeReclamation', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]),
      
      // Stats par cours
      Reclamation.aggregate([
        { $group: { _id: '$cours', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]),
      
      // Réclamations récentes (7 derniers jours)
      Reclamation.countDocuments({
        createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
      })
    ]);

    res.json({
      parStatut: stats[0],
      parPriorite: stats[1],
      parType: stats[2],
      parCours: stats[3],
      reclamationsRecentes: stats[4]
    });

  } catch (err) {
    console.error('Erreur stats réclamations:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}
