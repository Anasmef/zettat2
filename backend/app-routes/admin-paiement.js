
exports.post12897 = function({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager, bcrypt }){
app.post('/api/admin/paiement-managers', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { nom, email, telephone, motDePasse, actif = true } = req.body;

    // Validation des champs requis
    if (!nom || !email || !motDePasse || !telephone) {
      return res.status(400).json({ 
        message: 'Nom, email, téléphone et mot de passe sont requis' 
      });
    }

    // Validation du format email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ 
        message: 'Format d\'email invalide' 
      });
    }

    // Validation mot de passe
    if (motDePasse.length < 6) {
      return res.status(400).json({ 
        message: 'Le mot de passe doit contenir au moins 6 caractères' 
      });
    }

    // Vérifier si l'email existe déjà
    const existingManager = await PaiementManager.findOne({ email: email.toLowerCase().trim() });
    if (existingManager) {
      return res.status(400).json({ 
        message: 'Cet email est déjà utilisé par un autre gestionnaire' 
      });
    }

    // Hasher le mot de passe
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(motDePasse, saltRounds);

    // Créer le nouveau gestionnaire
    const manager = new PaiementManager({
      nom: nom.trim(),
      email: email.toLowerCase().trim(),
      telephone: telephone.trim(),
      motDePasse: hashedPassword,
      actif: actif
    });

    await manager.save();

    // Retourner les données sans le mot de passe
    const managerData = manager.toObject();
    delete managerData.motDePasse;

    res.status(201).json(managerData); // ✅ Return the manager data directly

  } catch (err) {
    console.error('Erreur création gestionnaire:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la création du gestionnaire',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.get12962 = function({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager }){
app.get('/api/admin/paiement-managers', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { page = 1, limit = 50, actif, search } = req.query;
    
    // Construire les filtres
    let filter = {};
    
    if (typeof actif !== 'undefined') {
      filter.actif = actif === 'true';
    }
    
    if (search) {
      filter.$or = [
        { nom: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { telephone: { $regex: search, $options: 'i' } }
      ];
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const managers = await PaiementManager
      .find(filter, { motDePasse: 0 }) // Exclude password
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await PaiementManager.countDocuments(filter);

    // ✅ Return managers array directly (as expected by frontend)
    res.json(managers);

  } catch (err) {
    console.error('Erreur récupération gestionnaires:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la récupération des gestionnaires',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.get13005 = function({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager }){
app.get('/api/admin/paiement-managers/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;

    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ 
        message: 'ID de gestionnaire invalide' 
      });
    }

    const manager = await PaiementManager.findById(id, { motDePasse: 0 });
    
    if (!manager) {
      return res.status(404).json({ 
        message: 'Gestionnaire de paiement non trouvé' 
      });
    }

    res.json(manager); // ✅ Return manager data directly

  } catch (err) {
    console.error('Erreur récupération gestionnaire:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la récupération du gestionnaire',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.put13036 = function({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager, bcrypt }){
app.put('/api/admin/paiement-managers/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    const { nom, email, telephone, motDePasse, actif } = req.body;

    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ 
        message: 'ID de gestionnaire invalide' 
      });
    }

    // Vérifier si le gestionnaire existe
    const existingManager = await PaiementManager.findById(id);
    if (!existingManager) {
      return res.status(404).json({ 
        message: 'Gestionnaire de paiement non trouvé' 
      });
    }

    // Préparer les mises à jour
    const updates = {};

    if (nom) {
      updates.nom = nom.trim();
    }

    if (email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ 
          message: 'Format d\'email invalide' 
        });
      }

      // Vérifier si l'email est déjà utilisé par un autre gestionnaire
      const emailExists = await PaiementManager.findOne({ 
        email: email.toLowerCase().trim(),
        _id: { $ne: id }
      });

      if (emailExists) {
        return res.status(400).json({ 
          message: 'Cet email est déjà utilisé par un autre gestionnaire' 
        });
      }

      updates.email = email.toLowerCase().trim();
    }

    if (telephone) {
      updates.telephone = telephone.trim();
    }

    if (typeof actif !== 'undefined') {
      updates.actif = Boolean(actif);
    }

    // Gestion du mot de passe
    if (motDePasse) {
      if (motDePasse.length < 6) {
        return res.status(400).json({ 
          message: 'Le mot de passe doit contenir au moins 6 caractères' 
        });
      }

      const saltRounds = 12;
      updates.motDePasse = await bcrypt.hash(motDePasse, saltRounds);
    }

    // Mettre à jour la date de modification
    updates.updatedAt = new Date();

    const updatedManager = await PaiementManager.findByIdAndUpdate(
      id,
      updates,
      { 
        new: true, 
        select: '-motDePasse',
        runValidators: true 
      }
    );

    res.json(updatedManager); // ✅ Return updated manager directly

  } catch (err) {
    console.error('Erreur mise à jour gestionnaire:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la mise à jour du gestionnaire',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.delete13131 = function({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager }){
app.delete('/api/admin/paiement-managers/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;

    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ 
        message: 'ID de gestionnaire invalide' 
      });
    }

    const manager = await PaiementManager.findById(id);
    
    if (!manager) {
      return res.status(404).json({ 
        message: 'Gestionnaire de paiement non trouvé' 
      });
    }

    // Optionnel : Vérifier s'il y a des transactions liées
    // const transactionsCount = await Transaction.countDocuments({ managerId: id });
    // if (transactionsCount > 0) {
    //   return res.status(400).json({ 
    //     message: 'Impossible de supprimer ce gestionnaire car il a des transactions associées' 
    //   });
    // }

    await PaiementManager.findByIdAndDelete(id);

    res.json({ 
      success: true,
      message: 'Gestionnaire de paiement supprimé avec succès',
      deletedManager: {
        id: manager._id,
        nom: manager.nom,
        email: manager.email
      }
    });

  } catch (err) {
    console.error('Erreur suppression gestionnaire:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la suppression du gestionnaire',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.patch13180 = function({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager }){
app.patch('/api/admin/paiement-managers/:id/toggle-active', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;

    // Validation de l'ID MongoDB
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ 
        message: 'ID de gestionnaire invalide' 
      });
    }

    const manager = await PaiementManager.findById(id);
    
    if (!manager) {
      return res.status(404).json({ 
        message: 'Gestionnaire de paiement non trouvé' 
      });
    }

    // Inverser le statut actif
    manager.actif = !manager.actif;
    manager.updatedAt = new Date();
    
    await manager.save();

    // Remove password before sending response
    const managerResponse = manager.toObject();
    delete managerResponse.motDePasse;

    res.json(managerResponse); // ✅ Return updated manager directly

  } catch (err) {
    console.error('Erreur changement statut gestionnaire:', err);
    res.status(500).json({ 
      message: 'Erreur serveur lors du changement de statut',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}
