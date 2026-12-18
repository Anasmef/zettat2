
exports.get858 = function({ app, authSuiviStaff, anneeScolaireCourante, compterRetards, Etudiant, CHAMPS_ETUDIANT, SuiviRetard, suggestionRetard }){
app.get('/api/retards/cumul', authSuiviStaff, async (req, res) => {
  try {
    const an = anneeScolaireCourante();
    const depuis = req.query.depuis ? new Date(req.query.depuis) : an.debut;

    const comptes = await compterRetards({ depuis });
    const ids = comptes.map(c => c._id);

    const [etudiants, suivis] = await Promise.all([
      Etudiant.find({ _id: { $in: ids }, hidden: { $ne: true } }).select(CHAMPS_ETUDIANT).lean(),
      SuiviRetard.find({ etudiant: { $in: ids }, anneeScolaire: an.label }).lean()
    ]);

    const mapEtu = new Map(etudiants.map(e => [String(e._id), e]));
    const mapSuivi = new Map(suivis.map(s => [String(s.etudiant), s]));

    const liste = comptes
      .filter(c => mapEtu.has(String(c._id)))
      .map(c => {
        const s = mapSuivi.get(String(c._id));
        const traiteJusqua = s?.traiteJusqua || 0;
        return {
          etudiant: mapEtu.get(String(c._id)),
          total: c.total,
          minutes: c.minutes,
          dernierRetard: c.dernier,
          traiteJusqua,
          enAttente: c.total > traiteJusqua,
          suggestion: suggestionRetard(c.total),
          derniereAction: s?.actions?.length ? s.actions[s.actions.length - 1] : null
        };
      })
      .sort((a, b) => (b.enAttente - a.enAttente) || (b.total - a.total));

    res.json({
      anneeScolaire: an.label,
      depuis,
      resume: { eleves: liste.length, enAttente: liste.filter(l => l.enAttente).length },
      etudiants: liste
    });
  } catch (err) {
    console.error('❌ GET retards cumul:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get906 = function({ app, authSuiviStaff, mongoose, anneeScolaireCourante, Etudiant, CHAMPS_ETUDIANT, Presence, SuiviRetard, compterRetards, suggestionRetard }){
app.get('/api/retards/etudiant/:id', authSuiviStaff, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'ID invalide' });

    const an = anneeScolaireCourante();
    const [etudiant, retards, suivi, comptes] = await Promise.all([
      Etudiant.findById(id).select(CHAMPS_ETUDIANT).lean(),
      Presence.find({ etudiant: id, present: true, retardMinutes: { $gt: 0 }, dateSession: { $gte: an.debut } })
        .sort({ dateSession: -1 })
        .select('cours matiere nomProfesseur dateSession heure periode retardMinutes retardSansDuree remarque')
        .lean(),
      SuiviRetard.findOne({ etudiant: id, anneeScolaire: an.label }).lean(),
      compterRetards({ etudiantIds: [id], depuis: an.debut })
    ]);

    if (!etudiant) return res.status(404).json({ message: 'Étudiant non trouvé' });

    const total = comptes[0]?.total || 0;
    res.json({
      anneeScolaire: an.label,
      etudiant,
      total,
      traiteJusqua: suivi?.traiteJusqua || 0,
      enAttente: total > (suivi?.traiteJusqua || 0),
      suggestion: suggestionRetard(total),
      retards,
      actions: (suivi?.actions || []).slice().reverse()
    });
  } catch (err) {
    console.error('❌ GET retards étudiant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.post943 = function({ app, authSuiviStaff, mongoose, anneeScolaireCourante, compterRetards, SuiviRetard }){
app.post('/api/retards/:etudiantId/action', authSuiviStaff, async (req, res) => {
  try {
    const { etudiantId } = req.params;
    const { type, note } = req.body;

    if (!mongoose.Types.ObjectId.isValid(etudiantId)) return res.status(400).json({ message: 'ID invalide' });
    if (!['renvoi_eleve', 'avertissement', 'convocation_parents', 'autre'].includes(type)) {
      return res.status(400).json({ message: "Type d'action invalide" });
    }
    if (type === 'autre' && !(note || '').trim()) {
      return res.status(400).json({ message: "Précisez l'action dans la note" });
    }

    const an = anneeScolaireCourante();
    const comptes = await compterRetards({ etudiantIds: [etudiantId], depuis: an.debut });
    const total = comptes[0]?.total || 0;
    if (total === 0) return res.status(400).json({ message: 'Cet élève n\'a aucun retard enregistré' });

    const suivi = await SuiviRetard.findOneAndUpdate(
      { etudiant: etudiantId, anneeScolaire: an.label },
      {
        $set: { traiteJusqua: total },
        $push: {
          actions: {
            type,
            numeroRetard: total,
            note: (note || '').trim(),
            date: new Date(),
            parNom: req.user?.nom || req.user?.nomComplet || 'Inconnu',
            parRole: req.userRole
          }
        }
      },
      { upsert: true, new: true }
    );

    res.status(201).json({ success: true, total, suivi });
  } catch (err) {
    console.error('❌ POST action retard:', err);
    res.status(500).json({ error: err.message });
  }
});
}
