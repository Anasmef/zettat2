
exports.post2802 = function({ app, authProfesseur, QRCode, Pointage }){
app.post('/api/scan-qr/:qrId', authProfesseur, async (req, res) => {
  try {
    const { qrId } = req.params;
    const professeur = req.professeur;
    
    console.log('=== SCAN QR ENTRÉE ===');
    console.log('QR ID:', qrId);
    console.log('Professeur:', professeur.nom);
    
    // ✅ Vérifier le QR code
    const qrCode = await QRCode.findOne({ qrId: qrId, isActive: true });
    
    if (!qrCode) {
      return res.status(404).json({
        success: false,
        message: 'QR code invalide ou introuvable'
      });
    }
    
    if (!qrCode.isValid()) {
      return res.status(400).json({
        success: false,
        message: 'QR code expiré'
      });
    }
    
    // ✅ Vérifier si déjà pointé AUJOURD'HUI (fuseau horaire Maroc)
    const maintenant = new Date();
    // Convertir en heure locale Maroc (UTC+1 en hiver, UTC+0 en été)
    const marocTime = new Date(maintenant.toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    
    const today = new Date(marocTime);
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const pointageExistant = await Pointage.findOne({
      professeur: professeur._id,
      date: { $gte: today, $lt: tomorrow }
    });
    
    if (pointageExistant) {
      console.log(`⚠️ ${professeur.nom} a déjà scanné aujourd'hui`);
      return res.status(400).json({
        success: false,
        message: 'Vous avez déjà scanné aujourd\'hui (entrée enregistrée)',
        pointageExistant: {
          heureEntree: pointageExistant.heureEntree,
          heureSortie: pointageExistant.heureSortie,
          statut: pointageExistant.statut
        }
      });
    }
    
    // ✅ CRÉER LE POINTAGE D'ENTRÉE POUR AUJOURD'HUI (heure Maroc)
    const heureEntree = marocTime.toLocaleTimeString('fr-FR', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    
    const nouveauPointage = new Pointage({
      professeur: professeur._id,
      nomProfesseur: professeur.nom,
      emailProfesseur: professeur.email,
      date: marocTime,
      heureEntree: heureEntree,
      timestampEntree: marocTime,
      codeQRId: qrId,
      statut: 'présent',
      ipAddress: req.ip
    });
    
    await nouveauPointage.save();
    
    // Incrémenter le compteur de scans
    qrCode.scansCount += 1;
    await qrCode.save();
    
    console.log(`✅ ENTRÉE enregistrée: ${professeur.nom} à ${heureEntree}`);
    
    res.json({
      success: true,
      message: `Entrée enregistrée à ${heureEntree}`,
      pointage: {
        professeur: professeur.nom,
        heureEntree: heureEntree,
        date: marocTime.toLocaleDateString('fr-FR'),
        statut: 'présent'
      }
    });
    
  } catch (error) {
    console.error('❌ ERREUR SCAN QR:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du scan',
      error: error.message
    });
  }
});
}
