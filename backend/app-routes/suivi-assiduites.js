
exports.get9455 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/suivi-assiduites/etudiants', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiants = await Etudiant.find({ hidden: { $ne: true } })
      .select('_id nomComplet email niveau cours anneeScolaire')
      .sort({ nomComplet: 1 });
    
    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9468 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/suivi-assiduites/presences', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const presences = await Presence.find()
      .select('etudiant cours dateSession present retardMinutes periode')
      .lean();
    
    res.json(presences);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9481 = function({ app, authAdminOrInscripteurOrPaiementManager, Rapport }){
app.get('/api/suivi-assiduites/rapports', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const rapports = await Rapport.find()
      .select('etudiant cours date descriptionIncident natureProbleme')
      .lean();
    
    res.json(rapports);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9494 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/suivi-assiduites/presences/etudiant/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const presences = await Presence.find({ etudiant: req.params.id }).sort({ dateSession: -1 });
    res.json(presences);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9504 = function({ app, authAdminOrInscripteurOrPaiementManager, Rapport }){
app.get('/api/suivi-assiduites/rapports/etudiant/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const rapports = await Rapport.find({ etudiant: req.params.id })
      .populate('professeur', 'nomComplet')
      .sort({ date: -1 });
    
    res.json(rapports);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}
