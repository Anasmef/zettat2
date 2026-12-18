
exports.post3810 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.post('/api/admin/professeur/:id/retard', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { tempsRetard, cours, remarque } = req.body;
    
    if (!tempsRetard) {
      return res.status(400).json({ message: 'Temps de retard requis' });
    }

    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    const retardData = {
      date: new Date(),
      tempsRetard: parseInt(tempsRetard),
      cours: cours || '',
      remarque: remarque || '',
      signalePar: req.user.id,
      signaleParModel: req.user.role === 'admin' ? 'Admin' : 'Inscripteur'
    };

    await professeur.ajouterRetard(retardData);
    
    res.json({ 
      message: 'Retard ajouté avec succès', 
      professeur: {
        id: professeur._id,
        nom: professeur.nom,
        statistiques: professeur.statistiques
      }
    });
  } catch (err) {
    console.error('Erreur ajout retard:', err);
    res.status(500).json({ message: 'Erreur lors de l\'ajout du retard' });
  }
});
}

exports.post3849 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.post('/api/admin/professeur/:id/absence', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { cours, justifiee, raisonJustification, remarque } = req.body;

    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    const absenceData = {
      date: new Date(),
      cours: cours || '',
      justifiee: justifiee || false,
      raisonJustification: justifiee ? raisonJustification || '' : '',
      remarque: remarque || '',
      signalePar: req.user.id,
      signaleParModel: req.user.role === 'admin' ? 'Admin' : 'Inscripteur'
    };

    await professeur.ajouterAbsence(absenceData);
    
    res.json({ 
      message: 'Absence ajoutée avec succès', 
      professeur: {
        id: professeur._id,
        nom: professeur.nom,
        statistiques: professeur.statistiques
      }
    });
  } catch (err) {
    console.error('Erreur ajout absence:', err);
    res.status(500).json({ message: 'Erreur lors de l\'ajout de l\'absence' });
  }
});
}

exports.get4324 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/admin/professeur/:id/historique', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id)
      .populate('retards.signalePar', 'nom')
      .populate('absences.signalePar', 'nom')
      .lean();

    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    // Trier les retards et absences par date (plus récent en premier)
    const retardsTries = professeur.retards.sort((a, b) => new Date(b.date) - new Date(a.date));
    const absencesTries = professeur.absences.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({
      professeur: {
        nom: professeur.nom,
        email: professeur.email,
        matiere: professeur.matiere,
        telephone: professeur.telephone
      },
      retards: retardsTries,
      absences: absencesTries,
      statistiques: professeur.statistiques
    });
  } catch (err) {
    console.error('Erreur récupération historique:', err);
    res.status(500).json({ message: 'Erreur lors de la récupération de l\'historique' });
  }
});
}
