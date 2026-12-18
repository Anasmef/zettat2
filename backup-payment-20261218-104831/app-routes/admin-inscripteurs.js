
exports.post5456 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Admin, bcrypt }){
app.post('/api/admin/inscripteurs', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { nom, email, motDePasse, telephone } = req.body;

    // Validation des champs requis
    if (!nom || !email || !motDePasse) {
      return res.status(400).json({ message: 'Nom, email et mot de passe requis' });
    }

    // Validation format email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({ message: 'Format d\'email invalide' });
    }

    // Validation mot de passe
    if (motDePasse.length < 6) {
      return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    // Vérifier si l'email existe déjà (tous modèles confondus)
    const [inscripteurExiste, adminExiste] = await Promise.all([
      Inscripteur.findOne({ email: email.toLowerCase().trim() }),
      Admin.findOne({ email: email.toLowerCase().trim() })
    ]);

    if (inscripteurExiste || adminExiste) {
      return res.status(400).json({ message: 'Email déjà utilisé' });
    }

    // Hasher le mot de passe
    const hashed = await bcrypt.hash(motDePasse, 12);
    
    const inscripteur = new Inscripteur({
      nom: nom.trim(),
      email: email.toLowerCase().trim(),
      telephone: telephone?.trim() || '',
      motDePasse: hashed,
      creeParAdmin: req.adminId
    });

    await inscripteur.save();
    
    // Retourner sans le mot de passe
    const inscripteurResponse = inscripteur.toObject();
    delete inscripteurResponse.motDePasse;

    res.status(201).json({ 
      message: 'Inscripteur créé avec succès', 
      inscripteur: inscripteurResponse 
    });
  } catch (err) {
    console.error('Erreur création inscripteur:', err);
    
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Email déjà utilisé' });
    }
    
    res.status(500).json({ 
      message: 'Erreur serveur lors de la création',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.get5522 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur }){
app.get('/api/admin/inscripteurs', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { page = 1, limit = 10, search, actif } = req.query;
    
    // Construire le filtre de recherche
    let filter = {};
    
    if (search) {
      filter.$or = [
        { nom: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (actif !== undefined) {
      filter.actif = actif === 'true';
    }
    
    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [inscripteurs, total] = await Promise.all([
      Inscripteur.find(filter)
        .select('-motDePasse')
        .populate('creeParAdmin', 'nom email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Inscripteur.countDocuments(filter)
    ]);
    
    res.json({
      inscripteurs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (err) {
    console.error('Erreur liste inscripteurs:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la récupération',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.get5572 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur }){
app.get('/api/admin/inscripteurs/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'ID d\'inscripteur invalide' });
    }
    
    const inscripteur = await Inscripteur.findById(id)
      .select('-motDePasse')
      .populate('creeParAdmin', 'nom email');
    
    if (!inscripteur) {
      return res.status(404).json({ message: 'Inscripteur introuvable' });
    }
    
    res.json(inscripteur);
  } catch (err) {
    console.error('Erreur récupération inscripteur:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la récupération',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.put5600 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Admin, bcrypt }){
app.put('/api/admin/inscripteurs/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    const { nom, email, motDePasse, telephone, actif } = req.body;
    
    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'ID d\'inscripteur invalide' });
    }
    
    // Vérifier que l'inscripteur existe
    const inscripteurExistant = await Inscripteur.findById(id);
    if (!inscripteurExistant) {
      return res.status(404).json({ message: 'Inscripteur introuvable' });
    }
    
    // Préparer les mises à jour
    const updates = {};
    
    if (nom && nom.trim() !== inscripteurExistant.nom) {
      updates.nom = nom.trim();
    }
    
    if (email && email.trim() !== inscripteurExistant.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return res.status(400).json({ message: 'Format d\'email invalide' });
      }
      
      // Vérifier unicité de l'email
      const [inscripteurEmail, adminEmail] = await Promise.all([
        Inscripteur.findOne({ email: email.toLowerCase().trim(), _id: { $ne: id } }),
        Admin.findOne({ email: email.toLowerCase().trim() })
      ]);
      
      if (inscripteurEmail || adminEmail) {
        return res.status(400).json({ message: 'Email déjà utilisé' });
      }
      
      updates.email = email.toLowerCase().trim();
    }
    
    if (telephone !== undefined) {
      updates.telephone = telephone?.trim() || '';
    }
    
    if (typeof actif !== 'undefined') {
      updates.actif = Boolean(actif);
    }
    
    // Gestion du mot de passe
    if (motDePasse && motDePasse.trim() !== '') {
      if (motDePasse.length < 6) {
        return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
      }
      
      updates.motDePasse = await bcrypt.hash(motDePasse, 12);
    }
    
    // Vérifier qu'il y a des modifications
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Aucune modification détectée' });
    }
    
    // Mettre à jour
    const inscripteurModifie = await Inscripteur.findByIdAndUpdate(
      id,
      { ...updates, updatedAt: new Date() },
      { new: true, runValidators: true }
    ).select('-motDePasse').populate('creeParAdmin', 'nom email');
    
    res.json({
      message: 'Inscripteur modifié avec succès',
      inscripteur: inscripteurModifie,
      champsModifies: Object.keys(updates)
    });
    
  } catch (err) {
    console.error('Erreur modification inscripteur:', err);
    
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Email déjà utilisé' });
    }
    
    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: 'Erreur de validation', errors });
    }
    
    res.status(500).json({ 
      message: 'Erreur serveur lors de la modification',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.patch5697 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur }){
app.patch('/api/admin/inscripteurs/:id/toggle', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'ID d\'inscripteur invalide' });
    }
    
    const inscripteur = await Inscripteur.findById(id);
    if (!inscripteur) {
      return res.status(404).json({ message: 'Inscripteur introuvable' });
    }
    
    // Inverser le statut actif
    inscripteur.actif = !inscripteur.actif;
    inscripteur.updatedAt = new Date();
    await inscripteur.save();
    
    const response = inscripteur.toObject();
    delete response.motDePasse;
    
    res.json({
      message: `Inscripteur ${inscripteur.actif ? 'activé' : 'désactivé'} avec succès`,
      inscripteur: response
    });
  } catch (err) {
    console.error('Erreur toggle inscripteur:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors du changement de statut',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.delete5733 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Etudiant, Professeur }){
app.delete('/api/admin/inscripteurs/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'ID d\'inscripteur invalide' });
    }
    
    const inscripteur = await Inscripteur.findById(id);
    if (!inscripteur) {
      return res.status(404).json({ message: 'Inscripteur introuvable' });
    }
    
    // Vérifier s'il a créé des étudiants ou professeurs
    const [etudiantsCount, professeursCount] = await Promise.all([
      Etudiant.countDocuments({ creeParInscripteur: id }),
      Professeur.countDocuments({ creeParInscripteur: id })
    ]);
    
    // Optionnel : empêcher la suppression s'il a des créations
    if (etudiantsCount > 0 || professeursCount > 0) {
      return res.status(400).json({
        message: `Impossible de supprimer: cet inscripteur a créé ${etudiantsCount} étudiant(s) et ${professeursCount} professeur(s)`,
        details: {
          etudiants: etudiantsCount,
          professeurs: professeursCount
        }
      });
    }
    
    // Supprimer l'inscripteur
    await Inscripteur.findByIdAndDelete(id);
    
    res.json({
      message: 'Inscripteur supprimé avec succès',
      inscripteurSupprime: {
        id: inscripteur._id,
        nom: inscripteur.nom,
        email: inscripteur.email
      }
    });
    
  } catch (err) {
    console.error('Erreur suppression inscripteur:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la suppression',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.patch5786 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, bcrypt }){
app.patch('/api/admin/inscripteurs/:id/reset-password', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    const { nouveauMotDePasse } = req.body;
    
    // Validation
    if (!nouveauMotDePasse || nouveauMotDePasse.length < 6) {
      return res.status(400).json({ message: 'Le nouveau mot de passe doit contenir au moins 6 caractères' });
    }
    
    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'ID d\'inscripteur invalide' });
    }
    
    const inscripteur = await Inscripteur.findById(id);
    if (!inscripteur) {
      return res.status(404).json({ message: 'Inscripteur introuvable' });
    }
    
    // Hasher le nouveau mot de passe
    const hashed = await bcrypt.hash(nouveauMotDePasse, 12);
    
    inscripteur.motDePasse = hashed;
    inscripteur.updatedAt = new Date();
    await inscripteur.save();
    
    res.json({
      message: 'Mot de passe réinitialisé avec succès',
      inscripteurId: inscripteur._id,
      nom: inscripteur.nom
    });
    
  } catch (err) {
    console.error('Erreur reset password:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la réinitialisation',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.get5829 = function({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Etudiant, Professeur }){
app.get('/api/admin/inscripteurs-stats', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const [
      totalInscripteurs,
      inscripteursActifs,
      inscripteursInactifs,
      etudiantsParInscripteur,
      professeursParInscripteur
    ] = await Promise.all([
      Inscripteur.countDocuments(),
      Inscripteur.countDocuments({ actif: true }),
      Inscripteur.countDocuments({ actif: false }),
      Etudiant.aggregate([
        { $match: { creeParInscripteur: { $exists: true, $ne: null } } },
        { $group: { _id: '$creeParInscripteur', count: { $sum: 1 } } }
      ]),
      Professeur.aggregate([
        { $match: { creeParInscripteur: { $exists: true, $ne: null } } },
        { $group: { _id: '$creeParInscripteur', count: { $sum: 1 } } }
      ])
    ]);
    
    res.json({
      totalInscripteurs,
      inscripteursActifs,
      inscripteursInactifs,
      activite: {
        etudiantsParInscripteur: etudiantsParInscripteur.length,
        professeursParInscripteur: professeursParInscripteur.length,
        totalCreations: etudiantsParInscripteur.reduce((sum, item) => sum + item.count, 0) +
                       professeursParInscripteur.reduce((sum, item) => sum + item.count, 0)
      }
    });
  } catch (err) {
    console.error('Erreur stats inscripteurs:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors du calcul des statistiques',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}
