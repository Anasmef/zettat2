
exports.post2705 = function({ app, authAdminOrInscripteurOrPaiementManager, QRCode, uuidv4, QRCodeGen }){
app.post('/api/admin/generate-qr', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const maintenant = new Date();
    const moisActuel = maintenant.getMonth() + 1; // 1-12
    const anneeActuelle = maintenant.getFullYear();
    
    console.log(`📅 Vérification QR pour ${moisActuel}/${anneeActuelle}`);
    
    // ✅ Vérifier s'il existe déjà un QR pour ce mois
    const qrExistant = await QRCode.findOne({ 
      mois: moisActuel,
      annee: anneeActuelle,
      isActive: true 
    });
    
    if (qrExistant && qrExistant.isValid()) {
      const joursRestants = qrExistant.getTimeRemaining();
      console.log(`✅ QR existant trouvé, ${joursRestants} jours restants`);
      
      return res.json({
        success: true,
        message: `QR Code actif pour ce mois (${joursRestants} jours restants)`,
        qrCode: {
          id: qrExistant.qrId,
          dataURL: qrExistant.dataURL,
          scanUrl: qrExistant.scanUrl,
          expiresAt: qrExistant.expiresAt,
          description: qrExistant.description,
          validiteJours: qrExistant.validiteJours,
          mois: qrExistant.mois,
          annee: qrExistant.annee,
          joursRestants: joursRestants,
          scansCount: qrExistant.scansCount
        }
      });
    }
    
    // ✅ Créer un nouveau QR pour ce mois (30 jours de validité)
    const qrId = uuidv4();
    const expirationTime = new Date(Date.now() + (30 * 24 * 60 * 60 * 1000)); // 30 jours
    
    const scanUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/scan-qr/${qrId}`;
    
    const qrCodeDataURL = await QRCodeGen.toDataURL(scanUrl, {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      width: 256
    });
    
    const nomMois = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 
                     'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
    
    const newQRCode = new QRCode({
      qrId: qrId,
      description: req.body.description || `Pointage ${nomMois[moisActuel - 1]} ${anneeActuelle}`,
      createdBy: req.adminId,
      mois: moisActuel,
      annee: anneeActuelle,
      expiresAt: expirationTime,
      validiteJours: 30,
      dataURL: qrCodeDataURL,
      scanUrl: scanUrl
    });
    
    await newQRCode.save();
    
    console.log(`✅ Nouveau QR créé pour ${nomMois[moisActuel - 1]} ${anneeActuelle} (valable 30 jours)`);
    
    res.json({
      success: true,
      message: `QR Code créé pour ${nomMois[moisActuel - 1]} ${anneeActuelle}`,
      qrCode: {
        id: qrId,
        dataURL: qrCodeDataURL,
        scanUrl: scanUrl,
        expiresAt: expirationTime,
        description: newQRCode.description,
        validiteJours: 30,
        mois: moisActuel,
        annee: anneeActuelle,
        joursRestants: 30,
        scansCount: 0
      }
    });
    
  } catch (error) {
    console.error('❌ Erreur génération QR:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la génération du QR code'
    });
  }
});
}
