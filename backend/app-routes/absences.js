
exports.get993 = function({ app, authSuiviStaff, jourMaroc, Presence, TZ_SUIVI, Etudiant, CHAMPS_ETUDIANT, SuiviAbsence }){
app.get('/api/absences/a-traiter', authSuiviStaff, async (req, res) => {
  try {
    const jours = Math.min(Math.max(parseInt(req.query.jours, 10) || 30, 1), 365);
    const aujourdhui = jourMaroc();
    const hier = jourMaroc(new Date(Date.now() - 86400000));
    const depuisDate = new Date(Date.now() - (jours + 2) * 86400000);
    const depuisStr = jourMaroc(depuisDate);

    const rows = await Presence.aggregate([
      { $match: { dateSession: { $gte: depuisDate } } },
      { $addFields: {
          jour: { $dateToString: { format: '%Y-%m-%d', date: '$dateSession', timezone: TZ_SUIVI } }
      } },
      { $match: { jour: { $lt: aujourdhui, $gte: depuisStr } } },
      { $group: {
          _id: { etudiant: '$etudiant', jour: '$jour' },
          total: { $sum: 1 },
          absentes: { $sum: { $cond: ['$present', 0, 1] } },
          cours: { $push: { $cond: ['$present', null, '$cours'] } }
      } },
      { $match: { absentes: { $gt: 0 } } }
    ]);

    const ids = [...new Set(rows.map(r => String(r._id.etudiant)))];
    const [etudiants, suivis] = await Promise.all([
      Etudiant.find({ _id: { $in: ids }, hidden: { $ne: true }, actif: true }).select(CHAMPS_ETUDIANT).lean(),
      SuiviAbsence.find({ etudiant: { $in: ids }, dateAbsence: { $gte: depuisStr } }).lean()
    ]);

    const mapEtu = new Map(etudiants.map(e => [String(e._id), e]));
    const mapSuivi = new Map(suivis.map(s => [`${s.etudiant}_${s.dateAbsence}`, s]));

    const items = rows
      .filter(r => mapEtu.has(String(r._id.etudiant)))
      .map(r => {
        const jour = r._id.jour;
        const s = mapSuivi.get(`${r._id.etudiant}_${jour}`);
        return {
          etudiant: mapEtu.get(String(r._id.etudiant)),
          jour,
          estHier: jour === hier,
          joursDepuis: Math.round((new Date(aujourdhui) - new Date(jour)) / 86400000),
          seancesAbsentes: r.absentes,
          seancesTotal: r.total,
          journeeComplete: r.absentes === r.total,
          cours: [...new Set((r.cours || []).filter(Boolean))],
          suivi: s && s.statut !== 'a_traiter'
            ? { statut: s.statut, note: s.note, traiteParNom: s.traiteParNom, traiteLe: s.traiteLe }
            : null
        };
      })
      .sort((a, b) => b.jour.localeCompare(a.jour) ||
                      a.etudiant.nomComplet.localeCompare(b.etudiant.nomComplet, 'fr'));

    res.json({
      aujourdhui,
      hier,
      jours,
      enAttente: items.filter(i => !i.suivi),
      traites: items.filter(i => i.suivi)
    });
  } catch (err) {
    console.error('❌ GET absences à traiter:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put1063 = function({ app, authSuiviStaff, mongoose, SuiviAbsence }){
app.put('/api/absences/traiter', authSuiviStaff, async (req, res) => {
  try {
    const { etudiantId, dates, dateAbsence, statut, note } = req.body;

    if (!mongoose.Types.ObjectId.isValid(etudiantId)) return res.status(400).json({ message: 'etudiantId invalide' });
    if (!['a_traiter', 'certificat_medical', 'engagement_signe', 'autre'].includes(statut)) {
      return res.status(400).json({ message: 'Statut invalide' });
    }

    const liste = (Array.isArray(dates) ? dates : dateAbsence ? [dateAbsence] : [])
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (liste.length === 0) return res.status(400).json({ message: 'Aucune date valide' });

    if (statut === 'a_traiter') {
      await SuiviAbsence.deleteMany({ etudiant: etudiantId, dateAbsence: { $in: liste } });
      return res.json({ success: true, annule: liste.length });
    }

    if (statut === 'autre' && !(note || '').trim()) {
      return res.status(400).json({ message: "Précisez l'action dans la note" });
    }

    const parNom = req.user?.nom || req.user?.nomComplet || 'Inconnu';
    await SuiviAbsence.bulkWrite(liste.map(d => ({
      updateOne: {
        filter: { etudiant: etudiantId, dateAbsence: d },
        update: { $set: {
          statut,
          note: (note || '').trim(),
          traiteParNom: parNom,
          traiteParRole: req.userRole,
          traiteLe: new Date()
        } },
        upsert: true
      }
    })));

    res.json({ success: true, traites: liste.length });
  } catch (err) {
    console.error('❌ PUT absences traiter:', err);
    res.status(500).json({ error: err.message });
  }
});
}
