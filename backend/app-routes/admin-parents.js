
exports.get7278 = function({ app, authAdmin, Parent }){
app.get('/api/admin/parents', authAdmin, async (req, res) => {
  try {
    const parents = await Parent.find()
      .populate('enfants', 'nomComplet email niveau anneeScolaire')
      .populate('creeParAdmin', 'nom prenom email')
      .select('-motDePasse')
      .sort({ createdAt: -1 });

    res.json(parents);
  } catch (err) {
    console.error('Erreur récupération parents:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7294 = function({ app, authAdmin, Parent }){
app.get('/api/admin/parents/:id', authAdmin, async (req, res) => {
  try {
    const parent = await Parent.findById(req.params.id)
      .populate('enfants', 'nomComplet email niveau anneeScolaire telephoneEtudiant')
      .populate('creeParAdmin', 'nom prenom email')
      .select('-motDePasse');

    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    res.json(parent);
  } catch (err) {
    console.error('Erreur récupération parent:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.post7313 = function({ app, authAdmin, Parent, Etudiant }){
app.post('/api/admin/parents', authAdmin, async (req, res) => {
  try {
    const { nomComplet, email, motDePasse, telephone, enfants } = req.body;

    // Validation
    if (!nomComplet || !email || !motDePasse) {
      return res.status(400).json({ 
        message: 'Nom complet, email et mot de passe sont requis' 
      });
    }

    // Vérifier si l'email existe déjà
    const existingParent = await Parent.findOne({ email: email.toLowerCase() });
    if (existingParent) {
      return res.status(400).json({ 
        message: 'Un parent avec cet email existe déjà' 
      });
    }

    // Vérifier que les enfants existent
    if (enfants && enfants.length > 0) {
      const etudiants = await Etudiant.find({ _id: { $in: enfants } });
      if (etudiants.length !== enfants.length) {
        return res.status(400).json({ 
          message: 'Un ou plusieurs étudiants sélectionnés n\'existent pas' 
        });
      }
    }

    // Créer le parent
    const parent = new Parent({
      nomComplet,
      email: email.toLowerCase(),
      motDePasse,
      telephone,
      enfants: enfants || [],
      creeParAdmin: req.userId,
      actif: true
    });

    await parent.save();

    // Retourner le parent sans le mot de passe
    const parentSafe = await Parent.findById(parent._id)
      .populate('enfants', 'nomComplet email niveau')
      .select('-motDePasse');

    res.status(201).json(parentSafe);
  } catch (err) {
    console.error('Erreur création parent:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put7368 = function({ app, authAdmin, Parent, Etudiant }){
app.put('/api/admin/parents/:id', authAdmin, async (req, res) => {
  try {
    const { nomComplet, email, telephone, enfants, actif, motDePasse } = req.body;

    const parent = await Parent.findById(req.params.id);
    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    // Vérifier l'unicité de l'email si modifié
    if (email && email.toLowerCase() !== parent.email) {
      const existingParent = await Parent.findOne({ 
        email: email.toLowerCase(),
        _id: { $ne: req.params.id }
      });
      if (existingParent) {
        return res.status(400).json({ 
          message: 'Un parent avec cet email existe déjà' 
        });
      }
      parent.email = email.toLowerCase();
    }

    // Vérifier les enfants si modifiés
    if (enfants && enfants.length > 0) {
      const etudiants = await Etudiant.find({ _id: { $in: enfants } });
      if (etudiants.length !== enfants.length) {
        return res.status(400).json({ 
          message: 'Un ou plusieurs étudiants sélectionnés n\'existent pas' 
        });
      }
      parent.enfants = enfants;
    }

    // Mettre à jour les champs
    if (nomComplet) parent.nomComplet = nomComplet;
    if (telephone !== undefined) parent.telephone = telephone;
    if (actif !== undefined) parent.actif = actif;
    
    // Changer le mot de passe si fourni
    if (motDePasse && motDePasse.trim() !== '') {
      parent.motDePasse = motDePasse;
    }

    await parent.save();

    // Retourner le parent mis à jour
    const parentUpdated = await Parent.findById(parent._id)
      .populate('enfants', 'nomComplet email niveau anneeScolaire')
      .select('-motDePasse');

    res.json(parentUpdated);
  } catch (err) {
    console.error('Erreur modification parent:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.delete7427 = function({ app, authAdmin, Parent }){
app.delete('/api/admin/parents/:id', authAdmin, async (req, res) => {
  try {
    const parent = await Parent.findByIdAndDelete(req.params.id);
    
    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    res.json({ message: 'Parent supprimé avec succès', parent });
  } catch (err) {
    console.error('Erreur suppression parent:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.patch7443 = function({ app, authAdmin, Parent }){
app.patch('/api/admin/parents/:id/toggle-actif', authAdmin, async (req, res) => {
  try {
    const parent = await Parent.findById(req.params.id);
    
    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    parent.actif = !parent.actif;
    await parent.save();

    const parentUpdated = await Parent.findById(parent._id)
      .populate('enfants', 'nomComplet email')
      .select('-motDePasse');

    res.json(parentUpdated);
  } catch (err) {
    console.error('Erreur toggle actif parent:', err);
    res.status(500).json({ error: err.message });
  }
});
}
