
exports.get1423 = function({ app, authProfesseur, Professeur }){
app.get('/api/professeur/ma-matiere', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId).select('matiere cours');
    
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    res.json({
      matiere: professeur.matiere,
      cours: professeur.cours
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.post2904 = function({ app, authProfesseur, Pointage }){
app.post('/api/professeur/sortie', authProfesseur, async (req, res) => {
  try {
    const professeur = req.professeur;
    
    console.log('=== SORTIE PROFESSEUR ===');
    console.log('Professeur:', professeur.nom);
    
    // Trouver le pointage d'aujourd'hui (heure Maroc)
    const marocTime = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    
    const today = new Date(marocTime);
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const pointage = await Pointage.findOne({
      professeur: professeur._id,
      date: { $gte: today, $lt: tomorrow }
    });
    
    if (!pointage) {
      return res.status(404).json({
        success: false,
        message: 'Aucune entrée enregistrée aujourd\'hui. Scannez d\'abord le QR code.'
      });
    }
    
    if (pointage.heureSortie) {
      return res.status(400).json({
        success: false,
        message: 'Sortie déjà enregistrée',
        heureSortie: pointage.heureSortie
      });
    }
    
    // ✅ ENREGISTRER LA SORTIE (heure Maroc) - Réutilise marocTime pour l'heure actuelle
    const marocTimeSortie = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    
    const heureSortie = marocTimeSortie.toLocaleTimeString('fr-FR', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    
    pointage.heureSortie = heureSortie;
    pointage.timestampSortie = marocTimeSortie;
    pointage.tempsPresence = pointage.calculerTempsPresence();
    
    await pointage.save();
    
    console.log(`✅ SORTIE enregistrée: ${professeur.nom} à ${heureSortie}`);
    console.log(`⏱️ Temps de présence: ${pointage.tempsPresence} minutes`);
    
    res.json({
      success: true,
      message: `Sortie enregistrée à ${heureSortie}`,
      pointage: {
        professeur: professeur.nom,
        heureEntree: pointage.heureEntree,
        heureSortie: heureSortie,
        tempsPresence: pointage.tempsPresence,
        statut: pointage.statut
      }
    });
    
  } catch (error) {
    console.error('❌ ERREUR SORTIE:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'enregistrement de la sortie',
      error: error.message
    });
  }
});
}

exports.get3332 = function({ app, authProfesseur, Professeur, Cours }){
app.get('/api/professeur/mes-cours', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // Les cours où ce professeur enseigne (depuis professeur.cours)
    const cours = await Cours.find({ 
      nom: { $in: professeur.cours }
    });

    res.json(cours);
  } catch (err) {
    console.error('Erreur récupération cours:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get3352 = function({ app, authProfesseur, Etudiant }){
app.get('/api/professeur/etudiants/cours/:cours', authProfesseur, async (req, res) => {
  try {
    const { cours } = req.params;
    
    const etudiants = await Etudiant.find({
      cours: cours, // L'étudiant a ce cours dans son tableau
      actif: true
    }).select('nomComplet email niveau cours');

    res.json(etudiants);
  } catch (err) {
    console.error('Erreur récupération étudiants:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get3406 = function({ app, authProfesseur, Pointage }){
app.get('/api/professeur/statut-aujourd-hui', authProfesseur, async (req, res) => {
  try {
    const professeur = req.professeur;
    
    const now = new Date();
    const marocTime = new Date(now.toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    
    const today = new Date(marocTime);
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const pointage = await Pointage.findOne({
      professeur: professeur._id,
      date: { $gte: today, $lt: tomorrow }
    });
    
    res.json({
      success: true,
      professeur: {
        nom: professeur.nom,
        email: professeur.email,
        matiere: professeur.matiere
      },
      aPointe: !!pointage,
      pointageAujourdhui: pointage ? {
        heureEntree: pointage.heureEntree,
        heureSortie: pointage.heureSortie,
        tempsPresence: pointage.tempsPresence,
        statut: pointage.statut
      } : null
    });
    
  } catch (error) {
    console.error('❌ Erreur statut:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération du statut'
    });
  }
});
}

exports.post4522 = function({ app, authProfesseur, Etudiant, Professeur, Reclamation }){
app.post('/api/professeur/reclamations', authProfesseur, async (req, res) => {
  try {
    const { etudiantId, typeReclamation, cours, dateIncident, priorite, description } = req.body;
    
    // Vérifications
    if (!etudiantId || !typeReclamation || !cours || !dateIncident) {
      return res.status(400).json({ 
        message: 'Veuillez remplir tous les champs obligatoires' 
      });
    }

    // Vérifier que l'étudiant existe et est autorisé dans ce cours
    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    if (!etudiant.cours.includes(cours)) {
      return res.status(400).json({ 
        message: 'Cet étudiant n\'est pas inscrit dans ce cours' 
      });
    }

    // Vérifier que le professeur enseigne ce cours
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur.cours.includes(cours)) {
      return res.status(400).json({ 
        message: 'Vous n\'enseignez pas ce cours' 
      });
    }

    // Créer la réclamation
    const reclamation = new Reclamation({
      professeur: req.professeurId,
      etudiant: etudiantId,
      cours,
      typeReclamation,
      dateIncident: new Date(dateIncident),
      priorite: priorite || 'Moyenne',
      description: description?.trim() || ''
    });

    await reclamation.save();

    // Populer les références pour la réponse
    await reclamation.populate([
      { path: 'professeur', select: 'nomComplet email' },
      { path: 'etudiant', select: 'nomComplet email niveau' }
    ]);

    res.status(201).json({
      message: 'Réclamation créée avec succès',
      reclamation
    });

  } catch (err) {
    console.error('Erreur création réclamation:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get4587 = function({ app, authProfesseur, Etudiant, Reclamation }){
app.get('/api/professeur/reclamations', authProfesseur, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    
    const { statut, priorite, cours, etudiant } = req.query;
    
    // Construire le filtre
    let filter = { professeur: req.professeurId };
    
    if (statut) filter.statut = statut;
    if (priorite) filter.priorite = priorite;
    if (cours) filter.cours = cours;
    if (etudiant) {
      // Rechercher l'étudiant par nom
      const etudiants = await Etudiant.find({
        nomComplet: new RegExp(etudiant, 'i')
      }).select('_id');
      filter.etudiant = { $in: etudiants.map(e => e._id) };
    }

    const reclamations = await Reclamation.find(filter)
      .populate([
        { path: 'etudiant', select: 'nomComplet email niveau image' },
        { path: 'adminTraitant', select: 'nomComplet email' }
      ])
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Reclamation.countDocuments(filter);
    
    // Statistiques rapides
    const stats = await Reclamation.aggregate([
      { $match: { professeur: req.professeurId } },
      {
        $group: {
          _id: '$statut',
          count: { $sum: 1 }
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
      stats: stats.reduce((acc, stat) => {
        acc[stat._id] = stat.count;
        return acc;
      }, {})
    });

  } catch (err) {
    console.error('Erreur récupération réclamations:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get4654 = function({ app, authProfesseur, Reclamation }){
app.get('/api/professeur/reclamations/:id', authProfesseur, async (req, res) => {
  try {
    const reclamation = await Reclamation.findOne({
      _id: req.params.id,
      professeur: req.professeurId
    }).populate([
      { path: 'etudiant', select: 'nomComplet email niveau image' },
      { path: 'adminTraitant', select: 'nomComplet email' }
    ]);

    if (!reclamation) {
      return res.status(404).json({ message: 'Réclamation non trouvée' });
    }

    res.json(reclamation);

  } catch (err) {
    console.error('Erreur récupération réclamation:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.put4680 = function({ app, authProfesseur, Reclamation }){
app.put('/api/professeur/reclamations/:id', authProfesseur, async (req, res) => {
  try {
    const reclamation = await Reclamation.findOne({
      _id: req.params.id,
      professeur: req.professeurId
    });

    if (!reclamation) {
      return res.status(404).json({ message: 'Réclamation non trouvée' });
    }

    // Ne permettre la modification que si la réclamation n'est pas encore traitée
    if (reclamation.statut !== 'En attente') {
      return res.status(400).json({ 
        message: 'Cette réclamation ne peut plus être modifiée' 
      });
    }

    const { typeReclamation, priorite, description } = req.body;
    
    if (typeReclamation) reclamation.typeReclamation = typeReclamation;
    if (priorite) reclamation.priorite = priorite;
    if (description !== undefined) reclamation.description = description.trim();

    await reclamation.save();

    await reclamation.populate([
      { path: 'etudiant', select: 'nomComplet email niveau' }
    ]);

    res.json({
      message: 'Réclamation modifiée avec succès',
      reclamation
    });

  } catch (err) {
    console.error('Erreur modification réclamation:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get4943 = function({ app, authProfesseur, Professeur, Etudiant }){
app.get('/api/professeur/etudiants', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // Récupérer les étudiants qui ont au moins un cours en commun avec ce professeur
    const etudiants = await Etudiant.find({ 
      cours: { $in: professeur.cours }, 
      actif: true 
    }).select('-motDePasse'); // Exclure le mot de passe

    res.json(etudiants);
  } catch (err) {
    console.error('Erreur lors de la récupération des étudiants:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get5029 = function({ app, authProfesseur, Professeur, Etudiant }){
app.get('/api/professeur/etudiants', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // Récupérer les étudiants qui ont au moins un cours en commun avec ce professeur
    const etudiants = await Etudiant.find({
      cours: { $in: professeur.cours },
      actif: true
    }).select('-motDePasse'); // Exclure le mot de passe

    res.json(etudiants);
  } catch (err) {
    console.error('Erreur lors de la récupération des étudiants:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get5182 = function({ app, authProfesseur, Presence }){
app.get('/api/professeur/presences', authProfesseur, async (req, res) => {
  const data = await Presence.find({ creePar: req.professeurId }).populate('etudiant', 'nomComplet');
  res.json(data);
});
}

exports.get5435 = function({ app, authProfesseur, Professeur, Etudiant }){
app.get('/api/professeur/etudiants', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Pas de professeur' });
    }

    const etudiants = await Etudiant.find({
      cours: { $in: professeur.cours },
      actif: true
    }).select('-email -motDePasse'); // ✅ exclure les champs sensibles

    res.json(etudiants);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.get5872 = function({ app, authProfesseur, Presence }){
app.get('/api/professeur/presences', authProfesseur, async (req, res) => {
  try {
    const data = await Presence.find({ creePar: req.professeurId })
      .populate('etudiant', 'nomComplet telephone')
      .sort({ dateSession: -1 });

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get5883 = function({ app, authProfesseur, Presence }){
app.get('/api/professeur/absences', authProfesseur, async (req, res) => {
  try {
    const absences = await Presence.find({
      creePar: req.professeurId,
      present: false
    }).populate('etudiant', 'nomComplet telephone');

    res.json(absences);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get5991 = function({ app, authProfesseur, Professeur, Cours }){
app.get('/api/professeur/mes-cours', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // Chercher les cours où ce professeur enseigne
    const cours = await Cours.find({ 
      professeur: { $in: [professeur.nom, professeur._id] }
    });

    res.json(cours);
  } catch (err) {
    console.error('Erreur récupération cours:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6011 = function({ app, authProfesseur, Professeur, Cours, Etudiant }){
app.get('/api/professeur/etudiants', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // Récupérer les cours du professeur
    const cours = await Cours.find({ 
      professeur: { $in: [professeur.nom, professeur._id] }
    });

    const nomsDesCours = cours.map(c => c.nom);

    // Récupérer les étudiants inscrits à ces cours
    const etudiants = await Etudiant.find({
      cours: { $in: nomsDesCours }
    }).select('nomDeFamille prenom nomComplet email cours');

    res.json(etudiants);
  } catch (err) {
    console.error('Erreur récupération étudiants:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6076 = function({ app, authProfesseur, Professeur, Cours }){
app.get('/api/professeur/mes-cours', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) return res.status(404).json({ message: 'Professeur non trouvé' });

    // جلب الكورسات التي عنده فقط
    const cours = await Cours.find({ professeur: professeur.nom }); // أو _id إذا كنت تستخدم ObjectId
    res.json(cours);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6854 = function({ app, authProfesseur, Document }){
app.get('/api/professeur/documents', authProfesseur, async (req, res) => {
  try {
    const docs = await Document.find({ creePar: req.professeurId }).sort({ dateUpload: -1 });
    res.json(docs);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get7110 = function({ app, authProfesseur, Exercice }){
app.get('/api/professeur/exercices/:cours', authProfesseur, async (req, res) => {
  try {
    const { cours } = req.params;

    // ✅ جلب التمارين فقط التي أُرسلت لهذا الأستاذ
    const exercices = await Exercice.find({ 
      cours, 
      professeur: req.professeurId // ✅ هذا هو الفرق
    }).populate('etudiant', 'nomComplet email');

    res.json(exercices);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.put7141 = function({ app, authProfesseur, Exercice }){
app.put('/api/professeur/exercices/:id/remarque', authProfesseur, async (req, res) => {
  try {
    const { remarque } = req.body;
    const { id } = req.params;

    const exercice = await Exercice.findByIdAndUpdate(
      id,
      { remarque },
      { new: true }
    );

    if (!exercice) return res.status(404).json({ message: 'Exercice non trouvé' });

    res.json({ message: '✅ Remarque ajoutée', exercice });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get7242 = function({ app, authProfesseur, Evenement }){
app.get('/api/professeur/notifications', authProfesseur, async (req, res) => {
  try {
    const notifications = [];

    const aujourdHui = new Date();
    const dans7jours = new Date();
    dans7jours.setDate(aujourdHui.getDate() + 7);

    const evenements = await Evenement.find({
      dateDebut: { $gte: aujourdHui, $lte: dans7jours }
    }).sort({ dateDebut: 1 });

    for (const e of evenements) {
      const joursRestants = Math.ceil((new Date(e.dateDebut) - aujourdHui) / (1000 * 60 * 60 * 24));

      notifications.push({
        id: `event_${e._id}`,
        title: `📅 ${e.titre}`,
        message:
          joursRestants === 0
            ? `📌 Aujourd'hui: ${e.titre}`
            : `⏳ Dans ${joursRestants} jour(s): ${e.titre}`,
        date: e.dateDebut
      });
    }

    res.json(notifications);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get9026 = function({ app, authProfesseur, Professeur, Presence }){
app.get('/api/professeur/retards/:cours', authProfesseur, async (req, res) => {
  try {
    const { cours } = req.params;
    const { date } = req.query; // Filtrer par date si fournie
    
    // ✅ تحقق أن الأستاذ يدرّس هذا الكورس
    const prof = await Professeur.findById(req.professeurId);
    if (!prof.cours.includes(cours)) {
      return res.status(403).json({ message: '❌ Accès non autorisé à ce cours.' });
    }

    let query = { 
      cours, 
      present: true,
      retardMinutes: { $gt: 0 }
    };

    // Filtrer par date si spécifiée
    if (date) {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      
      query.dateSession = {
        $gte: startDate,
        $lt: endDate
      };
    }

    const retards = await Presence.find(query)
      .populate('etudiant', 'nom prenom')
      .sort({ dateSession: -1, retardMinutes: -1 });

    res.json(retards);
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب بيانات التأخير', error: err.message });
  }
});
}

exports.get9281 = function({ app, authProfesseur, Professeur, Presence }){
app.get('/api/professeur/resume/:cours', authProfesseur, async (req, res) => {
  try {
    const { cours } = req.params;
    
    const prof = await Professeur.findById(req.professeurId);
    if (!prof.cours.includes(cours)) {
      return res.status(403).json({ message: '❌ Accès non autorisé.' });
    }

    const presences = await Presence.find({ cours })
      .populate('etudiant', 'nom prenom');

    // 📊 Grouper par étudiant
    const resumeParEtudiant = {};
    
    presences.forEach(p => {
      const etudiantId = p.etudiant._id.toString();
      
      if (!resumeParEtudiant[etudiantId]) {
        resumeParEtudiant[etudiantId] = {
          etudiant: p.etudiant,
          total: 0,
          presents: 0,
          absents: 0,
          retards: 0,
          totalRetardMinutes: 0
        };
      }
      
      const stats = resumeParEtudiant[etudiantId];
      stats.total++;
      
      if (p.present) {
        if (p.retardMinutes > 0) {
          stats.retards++;
          stats.totalRetardMinutes += p.retardMinutes;
        } else {
          stats.presents++;
        }
      } else {
        stats.absents++;
      }
    });

    // 📈 Convertir en array et ajouter pourcentages
    const resume = Object.values(resumeParEtudiant).map(stats => ({
      ...stats,
      pourcentagePresence: stats.total > 0 ? 
        Math.round(((stats.presents + stats.retards) / stats.total) * 100) : 0,
      pourcentageRetard: stats.total > 0 ? 
        Math.round((stats.retards / stats.total) * 100) : 0
    }));

    res.json(resume);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9699 = function({ app, authProfesseur, Professeur }){
app.get('/api/professeur/profile', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId).select('-motDePasse');
    if (!professeur) return res.status(404).json({ message: 'Professeur introuvable' });
    res.json(professeur);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get9710 = function({ app, authProfesseur, Pointage }){
app.get('/api/professeur/statut-aujourd-hui', authProfesseur, async (req, res) => {
  try {
    console.log('=== ROUTE STATUT AUJOURD\'HUI ===');
    
    // ✅ Le professeur est déjà récupéré par le middleware
    const professeur = req.professeur;
    
    console.log('Professeur récupéré:', professeur.nom);
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const pointageAujourdhui = await Pointage.findOne({
      professeur: professeur._id,
      date: { $gte: today, $lt: tomorrow }
    });
    
    res.json({
      success: true,
      professeur: {
        nom: professeur.nom,
        email: professeur.email,
        matiere: professeur.matiere
      },
      pointageAujourdhui: pointageAujourdhui ? {
        heure: pointageAujourdhui.heure,
        statut: pointageAujourdhui.statut,
        date: pointageAujourdhui.date.toLocaleDateString('fr-FR')
      } : null,
      aPointe: !!pointageAujourdhui
    });
    
  } catch (error) {
    console.error('❌ ERREUR ROUTE STATUT:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération du statut',
      error: error.message
    });
  }
});
}

exports.put10344 = function({ app, authProfesseur, Professeur, bcrypt }){
app.put('/api/professeur/profil', authProfesseur, async (req, res) => {
  try {
    const { email, motDePasse, motDePasseActuel } = req.body;

    // Récupérer le professeur actuel
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // Vérification du mot de passe actuel (obligatoire pour toute modification)
    if (!motDePasseActuel || motDePasseActuel.trim() === '') {
      return res.status(400).json({ message: 'Mot de passe actuel requis' });
    }

    const motDePasseValide = await bcrypt.compare(motDePasseActuel, professeur.motDePasse);
    if (!motDePasseValide) {
      return res.status(400).json({ message: 'Mot de passe actuel incorrect' });
    }

    const modifications = {};

    // Mise à jour de l'email
    if (email && email.trim() !== '') {
      const emailTrimmed = email.toLowerCase().trim();
      
      // Validation du format email
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailTrimmed)) {
        return res.status(400).json({ message: 'Format d\'email invalide' });
      }

      // Vérifier que l'email n'est pas déjà utilisé par un autre professeur
      const emailExiste = await Professeur.findOne({ 
        email: emailTrimmed, 
        _id: { $ne: req.professeurId } 
      });
      
      if (emailExiste) {
        return res.status(400).json({ message: 'Cet email est déjà utilisé' });
      }

      modifications.email = emailTrimmed;
    }

    // Mise à jour du mot de passe
    if (motDePasse && motDePasse.trim() !== '') {
      if (motDePasse.length < 6) {
        return res.status(400).json({ message: 'Le nouveau mot de passe doit contenir au moins 6 caractères' });
      }

      const hashedPassword = await bcrypt.hash(motDePasse.trim(), 10);
      modifications.motDePasse = hashedPassword;
    }

    // Vérifier qu'au moins une modification est demandée
    if (Object.keys(modifications).length === 0) {
      return res.status(400).json({ message: 'Aucune modification à effectuer' });
    }

    // Appliquer les modifications
    modifications.updatedAt = new Date();

    const professeurMiseAJour = await Professeur.findByIdAndUpdate(
      req.professeurId,
      modifications,
      { new: true, runValidators: true }
    );

    // Retourner la réponse sans le mot de passe
    const response = {
      _id: professeurMiseAJour._id,
      email: professeurMiseAJour.email,
      nom: professeurMiseAJour.nom,
      genre: professeurMiseAJour.genre,
      telephone: professeurMiseAJour.telephone,
      matiere: professeurMiseAJour.matiere,
      updatedAt: professeurMiseAJour.updatedAt
    };

    res.status(200).json({
      message: 'Profil mis à jour avec succès',
      professeur: response
    });

  } catch (err) {
    console.error('Erreur mise à jour profil professeur:', err);
    
    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: 'Erreur de validation', errors });
    }

    if (err.code === 11000) {
      return res.status(400).json({ message: 'Email déjà utilisé' });
    }

    res.status(500).json({
      message: 'Erreur interne du serveur',
      error: err.message
    });
  }
});
}

exports.get13500 = function({ app, authProfesseur, Professeur, Etudiant, Presence }){
app.get('/api/professeur/etudiants-absences/:coursNom', authProfesseur, async (req, res) => {
  try {
    const { coursNom } = req.params;
    const professeurId = req.professeurId;

    // Vérifier que le professeur enseigne ce cours
    const professeur = await Professeur.findById(professeurId);
    if (!professeur || !professeur.cours.includes(coursNom)) {
      return res.status(403).json({ 
        message: 'Vous n\'êtes pas autorisé à voir les étudiants de ce cours' 
      });
    }

    // Récupérer tous les étudiants de ce cours
    const etudiants = await Etudiant.find({
      cours: coursNom,
      actif: true
    }).select('nomComplet email telephoneEtudiant image genre');

    // Pour chaque étudiant, récupérer ses absences
    const etudiantsAvecAbsences = await Promise.all(
      etudiants.map(async (etudiant) => {
        // Toutes les absences pour ce cours
        const absences = await Presence.find({
          etudiant: etudiant._id,
          cours: coursNom,
          present: false
        }).sort({ dateSession: -1 });

        // Total des sessions pour ce cours
        const totalSessions = await Presence.countDocuments({
          etudiant: etudiant._id,
          cours: coursNom
        });

        // Absences récentes (7 derniers jours)
        const absencesRecentes = await Presence.countDocuments({
          etudiant: etudiant._id,
          cours: coursNom,
          present: false,
          dateSession: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        });

        // Absences ce mois
        const debutMois = new Date();
        debutMois.setDate(1);
        const absencesCeMois = await Presence.countDocuments({
          etudiant: etudiant._id,
          cours: coursNom,
          present: false,
          dateSession: { $gte: debutMois }
        });

        return {
          ...etudiant.toObject(),
          absences: {
            total: absences.length,
            recentes: absencesRecentes,
            ceMois: absencesCeMois,
            details: absences.slice(0, 10) // 10 dernières absences
          },
          sessions: {
            total: totalSessions,
            tauxPresence: totalSessions > 0 ? 
              (((totalSessions - absences.length) / totalSessions) * 100).toFixed(1) : 0
          }
        };
      })
    );

    // Trier par nombre d'absences (les plus absents en premier)
    etudiantsAvecAbsences.sort((a, b) => b.absences.total - a.absences.total);

    res.json({
      cours: coursNom,
      professeur: professeur.nom,
      etudiants: etudiantsAvecAbsences,
      statistiques: {
        totalEtudiants: etudiantsAvecAbsences.length,
        etudiantsProblematiques: etudiantsAvecAbsences.filter(e => e.absences.total >= 3).length,
        etudiantsCritiques: etudiantsAvecAbsences.filter(e => e.absences.total >= 5).length
      }
    });

  } catch (err) {
    console.error('Erreur récupération absences:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get13676 = function({ app, authProfesseur, Professeur, Etudiant, Message }){
app.get('/api/professeur/mes-etudiants-messages', authProfesseur, async (req, res) => {
  try {
    // 1. Récupérer les cours du professeur connecté
    const professeur = await Professeur.findById(req.professeurId).select('cours');
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    // 2. Trouver les étudiants qui ont au moins un cours commun
    const etudiants = await Etudiant.find({
      cours: { $in: professeur.cours }
    }).select('_id nomComplet email image genre lastSeen cours');

    // 3. Récupérer les messages de ce professeur
    const messages = await Message.find({ professeur: req.professeurId }).sort({ date: -1 });

    // 4. Mapper le dernier message par étudiant
    const lastMessagesMap = new Map();
    for (const msg of messages) {
      const etuId = msg.etudiant.toString();
      if (!lastMessagesMap.has(etuId)) {
        lastMessagesMap.set(etuId, {
          contenu: msg.contenu,
          date: msg.date,
          roleExpediteur: msg.roleExpediteur,
          fichier: msg.fichier
        });
      }
    }

    // 5. Fusionner les données des étudiants avec leur dernier message
    const result = etudiants.map(etudiant => ({
      ...etudiant.toObject(),
      dernierMessage: lastMessagesMap.get(etudiant._id.toString()) || null
    }));

    res.json(result);
  } catch (err) {
    console.error('Erreur lors de la récupération des étudiants:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get13756 = function({ app, authProfesseur, Professeur }){
app.get('/api/professeur/me', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId).select('-motDePasse');
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }
    res.json(professeur);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}
