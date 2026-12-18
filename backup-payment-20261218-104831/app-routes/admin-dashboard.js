
exports.get1821 = function({ app, authAdminOrInscripteurOrPaiementManager, Admin }){
app.get('/api/admin/dashboard', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const admin = await Admin.findById(req.adminId).select('-motDePasse');
    res.json({ message: 'Bienvenue sur le tableau de bord', admin });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}
