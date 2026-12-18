
exports.get3449 = function({ app, authAdminOrInscripteurOrPaiementManager, Pointage, Professeur }){
app.get('/api/admin/pointages', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { date } = req.query;
    
    let dateRecherche = date ? new Date(date) : new Date();
    dateRecherche.setHours(0, 0, 0, 0);
    
    const finJour = new Date(dateRecherche);
    finJour.setHours(23, 59, 59, 999);
    
    const pointages = await Pointage.find({
      date: { $gte: dateRecherche, $lte: finJour }
    }).populate('professeur', 'nom email matiere').sort({ createdAt: -1 });
    
    const tousProfesseurs = await Professeur.find({ actif: true });
    const professeursPointes = pointages.map(p => p.professeur?._id?.toString()).filter(Boolean);
    const professeursAbsents = tousProfesseurs.filter(p => 
      !professeursPointes.includes(p._id.toString())
    );
    
    const stats = {
      date: dateRecherche.toLocaleDateString('fr-FR'),
      totalProfesseurs: tousProfesseurs.length,
      presents: pointages.length,
      absents: professeursAbsents.length,
      tauxPresence: tousProfesseurs.length > 0 ? 
        Math.round((pointages.length / tousProfesseurs.length) * 100) : 0,
      avecSortie: pointages.filter(p => p.heureSortie).length,
      sansSortie: pointages.filter(p => !p.heureSortie).length
    };
    
    res.json({
      success: true,
      stats: stats,
      pointages: pointages.map(p => ({
        _id: p._id,
        nomProfesseur: p.nomProfesseur,
        emailProfesseur: p.emailProfesseur,
        heureEntree: p.heureEntree,
        heureSortie: p.heureSortie,
        tempsPresence: p.tempsPresence,
        statut: p.statut,
        date: p.date
      })),
      professeursAbsents: professeursAbsents.map(p => ({
        _id: p._id,
        nom: p.nom,
        email: p.email,
        matiere: p.matiere
      }))
    });
    
  } catch (error) {
    console.error('❌ Erreur récupération pointages:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des pointages'
    });
  }
});
}

exports.get3582 = function({ app, authAdmin, Pointage, Professeur }){
app.get('/api/admin/pointages', authAdmin, async (req, res) => {
  try {
    console.log('=== ROUTE ADMIN POINTAGES (sans date) ===');
    
    const { date } = req.query;
    
    // Date par défaut = aujourd'hui
    let dateRecherche = date ? new Date(date) : new Date();
    dateRecherche.setHours(0, 0, 0, 0);
    
    const finJour = new Date(dateRecherche);
    finJour.setHours(23, 59, 59, 999);
    
    console.log('Date recherchée:', dateRecherche.toLocaleDateString('fr-FR'));
    
    // Récupérer tous les pointages du jour avec populate
    const pointages = await Pointage.find({
      date: {
        $gte: dateRecherche,
        $lte: finJour
      }
    }).populate('professeur', 'nom email matiere').sort({ createdAt: -1 });
    
    console.log('Pointages trouvés:', pointages.length);
    
    // Récupérer tous les professeurs actifs
    const tousProfesseurs = await Professeur.find({ actif: true });
    console.log('Total professeurs actifs:', tousProfesseurs.length);
    
    // Identifier les professeurs qui ont pointé
    const professeursPointes = pointages.map(p => p.professeur?._id?.toString()).filter(Boolean);
    
    // Identifier les professeurs absents
    const professeursAbsents = tousProfesseurs.filter(p => 
      !professeursPointes.includes(p._id.toString())
    );
    
    console.log('Professeurs absents:', professeursAbsents.length);
    
    // Calculer les statistiques
    const stats = {
      date: dateRecherche.toLocaleDateString('fr-FR'),
      totalProfesseurs: tousProfesseurs.length,
      presents: pointages.filter(p => p.statut === 'présent').length,
      retards: pointages.filter(p => p.statut === 'retard').length,
      absents: professeursAbsents.length,
      tauxPresence: tousProfesseurs.length > 0 ? 
        Math.round((pointages.length / tousProfesseurs.length) * 100) : 0
    };
    
    console.log('Statistiques:', stats);
    
    res.json({
      success: true,
      stats: stats,
      pointages: pointages.map(p => ({
        _id: p._id,
        nomProfesseur: p.nomProfesseur,
        emailProfesseur: p.emailProfesseur,
        date: p.date,
        heure: p.heure,
        statut: p.statut,
        codeQRId: p.codeQRId,
        professeur: p.professeur ? {
          nom: p.professeur.nom,
          email: p.professeur.email,
          matiere: p.professeur.matiere
        } : null
      })),
      professeursAbsents: professeursAbsents.map(p => ({
        _id: p._id,
        nom: p.nom,
        email: p.email,
        matiere: p.matiere
      }))
    });
    
  } catch (error) {
    console.error('❌ Erreur récupération pointages:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des pointages',
      error: error.message
    });
  }
});
}

exports.get3670 = function({ app, authAdmin, Pointage, Professeur }){
app.get('/api/admin/pointages/:date', authAdmin, async (req, res) => {
  try {
    console.log('=== ROUTE ADMIN POINTAGES (avec date) ===');
    
    const { date } = req.params;
    
    let dateRecherche = new Date(date);
    dateRecherche.setHours(0, 0, 0, 0);
    
    const finJour = new Date(dateRecherche);
    finJour.setHours(23, 59, 59, 999);
    
    console.log('Date recherchée:', dateRecherche.toLocaleDateString('fr-FR'));
    
    const pointages = await Pointage.find({
      date: {
        $gte: dateRecherche,
        $lte: finJour
      }
    }).populate('professeur', 'nom email matiere').sort({ createdAt: -1 });
    
    const tousProfesseurs = await Professeur.find({ actif: true });
    const professeursPointes = pointages.map(p => p.professeur?._id?.toString()).filter(Boolean);
    const professeursAbsents = tousProfesseurs.filter(p => 
      !professeursPointes.includes(p._id.toString())
    );
    
    const stats = {
      date: dateRecherche.toLocaleDateString('fr-FR'),
      totalProfesseurs: tousProfesseurs.length,
      presents: pointages.filter(p => p.statut === 'présent').length,
      retards: pointages.filter(p => p.statut === 'retard').length,
      absents: professeursAbsents.length,
      tauxPresence: tousProfesseurs.length > 0 ? 
        Math.round((pointages.length / tousProfesseurs.length) * 100) : 0
    };
    
    res.json({
      success: true,
      stats: stats,
      pointages: pointages,
      professeursAbsents: professeursAbsents
    });
    
  } catch (error) {
    console.error('❌ Erreur récupération pointages avec date:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des pointages',
      error: error.message
    });
  }
});
}

exports.get9758 = function({ app, authAdmin, Pointage, Professeur }){
app.get('/api/admin/pointages', authAdmin, async (req, res) => {
  try {
    const { date } = req.query;
    
    // Date par défaut = aujourd'hui
    let dateRecherche = date ? new Date(date) : new Date();
    dateRecherche.setHours(0, 0, 0, 0);
    
    const finJour = new Date(dateRecherche);
    finJour.setHours(23, 59, 59, 999);
    
    // Récupérer tous les pointages du jour
    const pointages = await Pointage.find({
      date: {
        $gte: dateRecherche,
        $lte: finJour
      }
    }).populate('professeur', 'nom email matiere').sort({ createdAt: -1 });
    
    // Récupérer tous les professeurs pour voir qui n'a pas pointé
    const tousProfesseurs = await Professeur.find({ actif: true });
    const professeursPointes = pointages.map(p => p.professeur._id.toString());
    const professeursAbsents = tousProfesseurs.filter(p => 
      !professeursPointes.includes(p._id.toString())
    );
    
    // Statistiques
    const stats = {
      date: dateRecherche.toLocaleDateString('fr-FR'),
      totalProfesseurs: tousProfesseurs.length,
      presents: pointages.filter(p => p.statut === 'présent').length,
      retards: pointages.filter(p => p.statut === 'retard').length,
      absents: professeursAbsents.length,
      tauxPresence: tousProfesseurs.length > 0 ? 
        Math.round((pointages.length / tousProfesseurs.length) * 100) : 0
    };
    
    res.json({
      success: true,
      stats: stats,
      pointages: pointages,
      professeursAbsents: professeursAbsents.map(p => ({
        nom: p.nom,
        email: p.email,
        matiere: p.matiere
      }))
    });
    
  } catch (error) {
    console.error('Erreur récupération pointages:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des pointages'
    });
  }
});
}
