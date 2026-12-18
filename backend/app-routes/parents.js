
exports.get7469 = function({ app, authParent, Parent }){
app.get('/api/parents/me', authParent, async (req, res) => {
  try {
    const parent = await Parent.findById(req.userId)
      .populate({
        path: 'enfants',
        select: 'nomComplet email niveau anneeScolaire telephoneEtudiant image genre dateNaissance lieuNaissance nationalite codeMassar cours actif adresse transport nomCompletPere nomCompletMere travailPere travailMere telephonePere telephoneMere'
      })
      .select('-motDePasse');

    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    res.json(parent);
  } catch (err) {
    console.error('Erreur récupération profil parent:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7489 = function({ app, authParent, Parent, Etudiant, Seance }){
app.get('/api/parents/enfants/:enfantId/seances', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;
    
    // Vérifier que cet enfant appartient bien au parent connecté
    const parent = await Parent.findById(req.userId);
    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    const isParentOfChild = parent.enfants.some(
      e => e.toString() === enfantId
    );

    if (!isParentOfChild) {
      return res.status(403).json({ message: 'Accès non autorisé à cet enfant' });
    }

    // Récupérer l'enfant avec son cours
    const enfant = await Etudiant.findById(enfantId);
    if (!enfant) {
      return res.status(404).json({ message: 'Enfant non trouvé' });
    }

    // Récupérer toutes les séances correspondant au cours de l'enfant
    const seances = await Seance.find({ cours: enfant.cours })
      .populate('professeur', 'nom prenom email')
      .sort({ jour: 1, heureDebut: 1 })
      .lean();

    res.json(seances);
  } catch (err) {
    console.error('Erreur récupération séances enfant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7527 = function({ app, authParent, Parent, Seance }){
app.get('/api/parents/enfants/seances/tous', authParent, async (req, res) => {
  try {
    const parent = await Parent.findById(req.userId).populate('enfants');
    
    if (!parent || !parent.enfants || parent.enfants.length === 0) {
      return res.json([]);
    }

    const seancesParEnfant = {};

    for (const enfant of parent.enfants) {
      const seances = await Seance.find({ cours: enfant.cours })
        .populate('professeur', 'nom prenom email')
        .sort({ jour: 1, heureDebut: 1 })
        .lean();

      seancesParEnfant[enfant._id] = {
        enfant: {
          _id: enfant._id,
          nomComplet: enfant.nomComplet,
          niveau: enfant.niveau,
          cours: enfant.cours
        },
        seances: seances
      };
    }

    res.json(seancesParEnfant);
  } catch (err) {
    console.error('Erreur récupération séances:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7561 = function({ app, authParent, Parent, Presence }){
app.get('/api/parents/enfants/absences', authParent, async (req, res) => {
  try {
    const parent = await Parent.findById(req.userId).populate('enfants');
    
    if (!parent || !parent.enfants || parent.enfants.length === 0) {
      return res.json([]);
    }

    const enfantsIds = parent.enfants.map(e => e._id);

    // Récupérer toutes les absences des enfants
    const absences = await Presence.find({
      etudiant: { $in: enfantsIds },
      present: false
    })
    .populate('etudiant', 'nomComplet email niveau anneeScolaire')
    .sort({ dateSession: -1 })
    .lean();

    // Grouper par enfant
    const absencesParEnfant = {};
    absences.forEach(abs => {
      const etudiantId = abs.etudiant._id.toString();
      if (!absencesParEnfant[etudiantId]) {
        absencesParEnfant[etudiantId] = {
          etudiant: abs.etudiant,
          absences: [],
          total: 0
        };
      }
      absencesParEnfant[etudiantId].absences.push(abs);
      absencesParEnfant[etudiantId].total++;
    });

    res.json(Object.values(absencesParEnfant));
  } catch (err) {
    console.error('Erreur récupération absences:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7602 = function({ app, authParent, Parent, Presence }){
app.get('/api/parents/enfants/:enfantId/presences', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;
    const { date } = req.query;

    // Vérifier que cet enfant appartient bien au parent connecté
    const parent = await Parent.findById(req.userId);
    if (!parent || !parent.enfants.includes(enfantId)) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    // Construire la requête
    let query = { etudiant: enfantId };

    // Filtrer par date si spécifié
    if (date) {
      const startDate = new Date(date);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(date);
      endDate.setHours(23, 59, 59, 999);
      
      query.dateSession = {
        $gte: startDate,
        $lte: endDate
      };
    }

    // Récupérer les présences
    const presences = await Presence.find(query)
      .sort({ dateSession: -1, heure: -1 })
      .lean();

    res.json(presences);
  } catch (err) {
    console.error('Erreur récupération présences:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7642 = function({ app, authParent, Parent, Presence }){
app.get('/api/parents/enfants/:enfantId/presences/today', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;

    // Vérifier que cet enfant appartient bien au parent connecté
    const parent = await Parent.findById(req.userId);
    if (!parent || !parent.enfants.includes(enfantId)) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    // Date d'aujourd'hui
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Récupérer les présences d'aujourd'hui
    const presences = await Presence.find({
      etudiant: enfantId,
      dateSession: {
        $gte: today,
        $lt: tomorrow
      }
    })
    .sort({ heure: -1 })
    .lean();

    res.json(presences);
  } catch (err) {
    console.error('Erreur récupération présences du jour:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7676 = function({ app, authParent, Parent, Rapport }){
app.get('/api/parents/enfants/rapports', authParent, async (req, res) => {
  try {
    const parent = await Parent.findById(req.userId).populate('enfants');
    
    if (!parent || !parent.enfants || parent.enfants.length === 0) {
      return res.json([]);
    }

    const enfantsIds = parent.enfants.map(e => e._id);

    // Récupérer tous les rapports des enfants
    const rapports = await Rapport.find({
      etudiant: { $in: enfantsIds }
    })
    .populate('etudiant', 'nomComplet email niveau anneeScolaire')
    .populate('professeur', 'nom prenom email')
    .sort({ date: -1 })
    .lean();

    // Grouper par enfant
    const rapportsParEnfant = {};
    rapports.forEach(rapport => {
      const etudiantId = rapport.etudiant._id.toString();
      if (!rapportsParEnfant[etudiantId]) {
        rapportsParEnfant[etudiantId] = {
          etudiant: rapport.etudiant,
          rapports: [],
          total: 0
        };
      }
      rapportsParEnfant[etudiantId].rapports.push(rapport);
      rapportsParEnfant[etudiantId].total++;
    });

    res.json(Object.values(rapportsParEnfant));
  } catch (err) {
    console.error('Erreur récupération rapports:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7718 = function({ app, authParent, Parent, Presence, Rapport }){
app.get('/api/parents/enfants/:enfantId/stats', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;
    
    // Vérifier que l'enfant appartient bien au parent
    const parent = await Parent.findById(req.userId);
    if (!parent.enfants.includes(enfantId)) {
      return res.status(403).json({ 
        message: 'Vous n\'avez pas accès aux données de cet étudiant' 
      });
    }

    // Statistiques de présence
    const totalPresences = await Presence.countDocuments({ etudiant: enfantId });
    const absences = await Presence.countDocuments({ 
      etudiant: enfantId, 
      present: false 
    });
    const presences = await Presence.countDocuments({ 
      etudiant: enfantId, 
      present: true 
    });
    const retards = await Presence.countDocuments({ 
      etudiant: enfantId, 
      present: true,
      retardMinutes: { $gt: 0 }
    });

    // Statistiques de rapports
    const totalRapports = await Rapport.countDocuments({ etudiant: enfantId });
    const rapportsEnAttente = await Rapport.countDocuments({ 
      etudiant: enfantId, 
      statut: 'en_attente' 
    });

    // Taux de présence
    const tauxPresence = totalPresences > 0 
      ? Math.round((presences / totalPresences) * 100) 
      : 0;

    res.json({
      presences: {
        total: totalPresences,
        present: presences,
        absent: absences,
        retards: retards,
        tauxPresence
      },
      rapports: {
        total: totalRapports,
        enAttente: rapportsEnAttente
      }
    });
  } catch (err) {
    console.error('Erreur récupération stats:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7778 = function({ app, authParent, Parent, Presence }){
app.get('/api/parents/enfants/:enfantId/absences', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;
    const { dateDebut, dateFin } = req.query;
    
    // Vérifier que l'enfant appartient bien au parent
    const parent = await Parent.findById(req.userId);
    if (!parent.enfants.includes(enfantId)) {
      return res.status(403).json({ 
        message: 'Vous n\'avez pas accès aux données de cet étudiant' 
      });
    }

    let query = { 
      etudiant: enfantId, 
      present: false 
    };

    // Filtres de date
    if (dateDebut || dateFin) {
      query.dateSession = {};
      if (dateDebut) query.dateSession.$gte = new Date(dateDebut);
      if (dateFin) query.dateSession.$lte = new Date(dateFin);
    }

    const absences = await Presence.find(query)
      .sort({ dateSession: -1 })
      .lean();

    res.json(absences);
  } catch (err) {
    console.error('Erreur récupération absences enfant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get7815 = function({ app, authParent, Parent, Rapport }){
app.get('/api/parents/enfants/:enfantId/rapports', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;
    const { dateDebut, dateFin, statut } = req.query;
    
    // Vérifier que l'enfant appartient bien au parent
    const parent = await Parent.findById(req.userId);
    if (!parent.enfants.includes(enfantId)) {
      return res.status(403).json({ 
        message: 'Vous n\'avez pas accès aux données de cet étudiant' 
      });
    }

    let query = { etudiant: enfantId };

    // Filtres
    if (statut) {
      query.statut = statut;
    }
    
    if (dateDebut || dateFin) {
      query.date = {};
      if (dateDebut) query.date.$gte = new Date(dateDebut);
      if (dateFin) query.date.$lte = new Date(dateFin);
    }

    const rapports = await Rapport.find(query)
      .populate('professeur', 'nom prenom email')
      .sort({ date: -1 });

    res.json(rapports);
  } catch (err) {
    console.error('Erreur récupération rapports enfant:', err);
    res.status(500).json({ error: err.message });
  }
});
}
