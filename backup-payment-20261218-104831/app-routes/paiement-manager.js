
exports.get10543 = function({ app, authAdminOrPaiementManager, Etudiant, Paiement }){
app.get('/api/paiement-manager/stats', authAdminOrPaiementManager, async (req, res) => {
  try {
    console.log('🔍 Route stats paiement-manager appelée');
    
    // Récupérer tous les étudiants actifs
    const etudiants = await Etudiant.find({ actif: true });
    console.log('📊 Étudiants actifs trouvés:', etudiants.length);
    
    // Récupérer tous les paiements
    const paiements = await Paiement.find();
    console.log('💰 Paiements trouvés:', paiements.length);
    
    // Calculs
    const totalEtudiants = etudiants.length;
    const etudiantsPayes = etudiants.filter(e => e.paye === true).length;
    const montantTotal = etudiants.reduce((acc, e) => acc + (e.prixTotal || 0), 0);
    const montantCollecte = paiements.reduce((acc, p) => acc + (p.montant || 0), 0);
    
    // Simple calcul d'expirés (étudiants non payés)
    const paiementsExpires = totalEtudiants - etudiantsPayes;
    
    const statsData = {
      totalEtudiants,
      etudiantsPayes,
      montantTotal,
      montantCollecte,
      paiementsExpires,
      tauxCollection: montantTotal > 0 ? ((montantCollecte / montantTotal) * 100).toFixed(1) : 0
    };
    
    console.log('📈 Stats calculées:', statsData);
    res.json(statsData);
    
  } catch (err) {
    console.error('❌ Erreur route stats:', err);
    res.status(500).json({ 
      error: err.message,
      totalEtudiants: 0,
      etudiantsPayes: 0,
      montantTotal: 0,
      montantCollecte: 0,
      paiementsExpires: 0,
      tauxCollection: 0
    });
  }
});
}

exports.get10996 = function({ app, authAdminOrPaiementManager, Etudiant }){
app.get('/api/paiement-manager/etudiants-nouveaux', authAdminOrPaiementManager, async (req, res) => {
  try {
    const etudiants = await Etudiant.find({ 
      actif: true,
      $or: [
        { prixTotal: { $exists: false } },
        { prixTotal: 0 },
        { prixTotal: null }
      ]
    })
    .select('-motDePasse')
    .sort({ createdAt: -1 })
    .limit(10); // Limiter aux 10 plus récents
    
    res.json(etudiants);
  } catch (err) {
    console.error('Erreur récupération nouveaux étudiants:', err);
    res.status(500).json({ error: err.message });
  }
});
}
