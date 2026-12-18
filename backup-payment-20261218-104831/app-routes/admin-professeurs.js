
exports.get3780 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/admin/professeurs-avec-stats', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeurs = await Professeur.find({})
      .select('nom email matiere cours actif retards absences statistiques telephone')
      .lean();
    
    // Transformer les données pour correspondre à ce que le frontend attend
    const professeursTransformes = professeurs.map(prof => ({
      _id: prof._id,
      nom: prof.nom,
      email: prof.email,
      matiere: prof.matiere,
      cours: prof.cours,
      telephone: prof.telephone,
      actif: prof.actif,
      retards: prof.statistiques?.totalRetards || 0,
      absences: prof.statistiques?.totalAbsences || 0,
      tempsRetardTotal: prof.statistiques?.tempsRetardTotal || 0,
      absencesJustifiees: prof.statistiques?.absencesJustifiees || 0,
      dernierRetard: prof.statistiques?.dernierRetard || null,
      derniereAbsence: prof.statistiques?.derniereAbsence || null
    }));
    
    res.json(professeursTransformes);
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la récupération des professeurs' });
  }
});
}

exports.get9687 = function({ app, Professeur }){
app.get('/api/admin/professeurs-par-cours/:coursNom', async (req, res) => {
  try {
    const coursNom = req.params.coursNom;

    const profs = await Professeur.find({ cours: coursNom }).select('_id nom matiere');
    res.json(profs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}
