
exports.get9925 = function({ app, authInscripteur, Inscripteur, Etudiant, Professeur, Cours }){
app.get('/api/inscripteur/dashboard', authInscripteur, async (req, res) => {
  try {
    const inscripteur = await Inscripteur.findById(req.inscripteurId).select('-motDePasse');
    
    // Statistiques complètes (pas seulement ce qu'il a créé)
    const [
      totalEtudiants,
      etudiantsActifs,
      totalProfesseurs,
      professeursActifs,
      totalCours,
      etudiantsCreesParInscripteur,
      professeursCreesParInscripteur
    ] = await Promise.all([
      Etudiant.countDocuments(),
      Etudiant.countDocuments({ actif: true }),
      Professeur.countDocuments(),
      Professeur.countDocuments({ actif: true }),
      Cours.countDocuments(),
      Etudiant.countDocuments({ creeParInscripteur: req.inscripteurId }),
      Professeur.countDocuments({ creeParInscripteur: req.inscripteurId })
    ]);
    
    res.json({ 
      message: 'Dashboard inscripteur',
      inscripteur,
      statistiques: {
        // Stats globales
        totalEtudiants,
        etudiantsActifs,
        totalProfesseurs,
        professeursActifs,
        totalCours,
        // Stats personnelles
        mesCreations: {
          etudiants: etudiantsCreesParInscripteur,
          professeurs: professeursCreesParInscripteur
        }
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}
