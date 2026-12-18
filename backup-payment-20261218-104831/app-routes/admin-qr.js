
exports.get3511 = function({ app, authAdminOrInscripteurOrPaiementManager, QRCode }){
app.get('/api/admin/qr-codes-actifs', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const qrCodesActifs = await QRCode.find({ 
      isActive: true,
      expiresAt: { $gt: new Date() }
    }).sort({ createdAt: -1 });
    
    const qrCodesFormates = qrCodesActifs.map(qr => ({
      id: qr.qrId,
      description: qr.description,
      mois: qr.mois,
      annee: qr.annee,
      joursRestants: qr.getTimeRemaining(),
      scansCount: qr.scansCount,
      createdAt: qr.createdAt,
      expiresAt: qr.expiresAt
    }));
    
    res.json({
      success: true,
      qrCodesActifs: qrCodesFormates
    });
    
  } catch (error) {
    console.error('❌ Erreur QR codes actifs:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des QR codes'
    });
  }
});
}

exports.delete3544 = function({ app, authAdminOrInscripteurOrPaiementManager, QRCode }){
app.delete('/api/admin/qr-code/:qrId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { qrId } = req.params;
    
    const qrCode = await QRCode.findOne({ qrId: qrId });
    
    if (!qrCode) {
      return res.status(404).json({
        success: false,
        message: 'QR code introuvable'
      });
    }
    
    qrCode.isActive = false;
    await qrCode.save();
    
    console.log(`🗑️ QR Code désactivé: ${qrId}`);
    
    res.json({
      success: true,
      message: 'QR code supprimé avec succès'
    });
    
  } catch (error) {
    console.error('❌ Erreur suppression QR:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la suppression du QR code'
    });
  }
});
}

exports.get9816 = function({ app, authAdmin, QRCode }){
app.get('/api/admin/qr-codes-actifs', authAdmin, async (req, res) => {
  try {
    const qrCodesActifs = await QRCode.find({
      isActive: true,
      expiresAt: { $gt: new Date() }
    }).sort({ createdAt: -1 });
    
    const qrCodesFormates = qrCodesActifs.map(qr => ({
      id: qr.qrId,
      description: qr.description,
      createdAt: qr.createdAt,
      expiresAt: qr.expiresAt,
      scansCount: qr.scansCount,
      tempsRestant: qr.getTimeRemaining(),
      dataURL: qr.dataURL
    }));
    
    res.json({
      success: true,
      qrCodesActifs: qrCodesFormates,
      total: qrCodesFormates.length
    });
    
  } catch (error) {
    console.error('Erreur récupération QR codes actifs:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des QR codes'
    });
  }
});
}

exports.delete9849 = function({ app, authAdmin, QRCode }){
app.delete('/api/admin/qr-code/:qrId', authAdmin, async (req, res) => {
  try {
    const { qrId } = req.params;
    
    const qrCode = await QRCode.findOneAndUpdate(
      { qrId: qrId },
      { isActive: false },
      { new: true }
    );
    
    if (!qrCode) {
      return res.status(404).json({
        success: false,
        message: 'QR code non trouvé'
      });
    }
    
    res.json({
      success: true,
      message: 'QR code désactivé avec succès'
    });
    
  } catch (error) {
    console.error('Erreur suppression QR code:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la suppression du QR code'
    });
  }
});
}
