
exports.post615 = function({ app, PUBLIC_PASSWORD }){
app.post('/api/public/login', (req, res) => {
  const { password } = req.body;
  if (password === PUBLIC_PASSWORD) {
    return res.json({ success: true, message: 'Accès autorisé' });
  }
  return res.status(401).json({ success: false, message: 'Mot de passe incorrect' });
});
}

exports.get624 = function({ app, verifyPublicPassword, Admin, Inscripteur, Professeur }){
app.get('/api/public/dashboard', verifyPublicPassword, async (req, res) => {
  try {
    const [admins, inscripteurs, professeurs] = await Promise.all([
      Admin.find({}).select('-motDePasse').lean(),
      Inscripteur.find({}).select('-motDePasse').lean(),
      Professeur.find({}).select('-motDePasse').lean(),
    ]);

    res.json({
      admins: admins.map(a => ({
        _id: a._id,
        nom: a.nom || a.name || '',
        email: a.email,
        actif: a.actif !== false,
        lastSeen: a.lastSeen,
        role: 'Admin',
        minutesAcces: a.minutesAcces || 0,
      })),
      inscripteurs: inscripteurs.map(i => ({
        _id: i._id,
        nom: i.nom,
        email: i.email,
        actif: i.actif !== false,
        lastSeen: i.lastSeen,
        role: 'Manager',
        minutesAcces: i.minutesAcces || 0,
      })),
      professeurs: professeurs.map(p => ({
        _id: p._id,
        nom: p.nom,
        email: p.email,
        actif: p.actif,
        lastSeen: p.lastSeen,
        role: 'Professeur',
        minutesAcces: p.minutesAcces || 0,
        matiere: p.matiere,
        cours: p.cours,
        statistiques: p.statistiques,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.patch672 = function({ app, verifyPublicPassword, Admin, Inscripteur, Professeur }){
app.patch('/api/public/minutes/:role/:id', verifyPublicPassword, async (req, res) => {
  const { role, id } = req.params;
  const { minutes } = req.body;

  if (typeof minutes !== 'number' || minutes < 0) {
    return res.status(400).json({ message: 'Minutes invalides' });
  }

  try {
    let Model;
    if (role === 'admin') Model = Admin;
    else if (role === 'manager') Model = Inscripteur;
    else if (role === 'professeur') Model = Professeur;
    else return res.status(400).json({ message: 'Rôle invalide' });

    const updated = await Model.findByIdAndUpdate(
      id,
      { minutesAcces: minutes },
      { new: true }
    ).select('-motDePasse');

    if (!updated) return res.status(404).json({ message: 'Compte non trouvé' });

    res.json({ success: true, minutesAcces: updated.minutesAcces });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.get1107 = function({ app, verifyPublicPassword, Etudiant }){
app.get('/api/public/etudiants', verifyPublicPassword, async (req, res) => {
  try {
    const etudiants = await Etudiant.find({ hidden: { $ne: true } })
      .select('nomComplet codeMassar niveau cours image genre')
      .lean();
    res.json(etudiants);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.patch1120 = function({ app, verifyPublicPassword, Etudiant }){
app.patch('/api/public/etudiant/:id/classe', verifyPublicPassword, async (req, res) => {
  const { id } = req.params;
  const { niveau, cours } = req.body;

  try {
    const updateData = {};
    if (niveau !== undefined) updateData.niveau = niveau;
    if (cours !== undefined) updateData.cours = cours;

    const updated = await Etudiant.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    ).select('nomComplet codeMassar niveau cours');

    if (!updated) return res.status(404).json({ message: 'Étudiant non trouvé' });

    res.json({ success: true, etudiant: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.get1145 = function({ app, verifyPublicPassword, mongoose }){
app.get('/api/public/cours', verifyPublicPassword, async (req, res) => {
  try {
    const Cours = mongoose.model('Cours');
    const cours = await Cours.find({}).select('nom').lean();
    res.json(cours);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.get10217 = function({ app, Etudiant }){
app.get('/public/:id', async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id)
      .select('-motDePasse -__v'); // Exclure le mot de passe

    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // Retourner les informations de l'étudiant
    res.json(etudiant);
  } catch (error) {
    console.error('Erreur lors de la récupération de l\'étudiant:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}
