
exports.post10334 = function({ app, authAdminOrInscripteurOrPaiementManager, Commercial }){
app.post('/api/commerciaux', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { nom, telephone, email } = req.body;
    const nouveau = new Commercial({ nom, telephone, email });
    await nouveau.save();
    res.status(201).json(nouveau);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get10448 = function({ app, authAdminOrInscripteurOrPaiementManager, Commercial }){
app.get('/api/commerciaux', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const commerciaux = await Commercial.find().sort({ nom: 1 });
    res.json(commerciaux);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}
