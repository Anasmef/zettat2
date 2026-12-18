
exports.get7207 = function({ app, authAdminOrPaiementManager, ContactMessage }){
app.get('/api/admin/contact-messages', authAdminOrPaiementManager, async (req, res) => {
  try {
    console.log('User making request:', req.userRole, req.user._id);
    const messages = await ContactMessage.find().sort({ date: -1 });
    console.log('Messages found:', messages.length);
    res.status(200).json(messages);
  } catch (err) {
    console.error('❌ Erreur récupération messages:', err);
    res.status(500).json({ 
      message: '❌ Erreur serveur',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});
}

exports.delete7221 = function({ app, authAdminOrPaiementManager, ContactMessage }){
app.delete('/api/admin/contact-messages/:id', authAdminOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;

    const deleted = await ContactMessage.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: '❌ Message non trouvé' });
    }

    res.status(200).json({ message: '✅ Message supprimé avec succès' });
  } catch (error) {
    console.error('❌ Erreur suppression message:', error);
    res.status(500).json({ message: '❌ Erreur serveur' });
  }
});
}
