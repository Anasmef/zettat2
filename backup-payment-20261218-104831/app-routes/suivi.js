
exports.get5214 = function({ app, authSuiviStaff, jourMaroc, Presence, anneeScolaireCourante, Etudiant, CHAMPS_ETUDIANT, SuiviAbsence, compterRetards, SuiviRetard, suggestionRetard }){
app.get('/api/suivi/jour', authSuiviStaff, async (req, res) => {
  try {
    const aujourdhui = jourMaroc();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : aujourdhui;

    // Fenêtre large autour du jour, puis filtre exact en heure du Maroc
    const base = new Date(`${date}T12:00:00Z`);
    const debut = new Date(base.getTime() - 36 * 3600 * 1000);
    const fin = new Date(base.getTime() + 36 * 3600 * 1000);

    const toutes = await Presence.find({ dateSession: { $gte: debut, $lte: fin } })
      .select('etudiant cours matiere nomProfesseur dateSession heure periode present retardMinutes retardSansDuree remarque')
      .lean();
    const sessions = toutes.filter((p) => jourMaroc(p.dateSession) === date);

    const parEtu = new Map();
    for (const p of sessions) {
      const k = String(p.etudiant);
      if (!parEtu.has(k)) parEtu.set(k, []);
      parEtu.get(k).push(p);
    }

    const concernes = [...parEtu.keys()].filter((id) =>
      parEtu.get(id).some((p) => !p.present || p.retardMinutes > 0)
    );
    const idsRetard = concernes.filter((id) =>
      parEtu.get(id).some((p) => p.present && p.retardMinutes > 0)
    );

    const an = anneeScolaireCourante();
    const [etudiants, suivisAbs, comptes, suivisRet] = await Promise.all([
      Etudiant.find({ _id: { $in: concernes }, hidden: { $ne: true } }).select(CHAMPS_ETUDIANT).lean(),
      SuiviAbsence.find({ etudiant: { $in: concernes }, dateAbsence: date }).lean(),
      idsRetard.length ? compterRetards({ etudiantIds: idsRetard, depuis: an.debut }) : [],
      SuiviRetard.find({ etudiant: { $in: idsRetard }, anneeScolaire: an.label }).lean()
    ]);

    const mapEtu = new Map(etudiants.map((e) => [String(e._id), e]));
    const mapAbs = new Map(suivisAbs.map((s) => [String(s.etudiant), s]));
    const mapCompte = new Map(comptes.map((c) => [String(c._id), c]));
    const mapRet = new Map(suivisRet.map((s) => [String(s.etudiant), s]));

    const detail = (p) => ({
      cours: p.cours,
      matiere: p.matiere || '',
      nomProfesseur: p.nomProfesseur || '',
      heure: p.heure || '',
      periode: p.periode || ''
    });
    const nomDe = (id) => mapEtu.get(id)?.nomComplet || '';

    // ----- Absences du jour -----
    const absences = concernes
      .filter((id) => mapEtu.has(id))
      .map((id) => {
        const ps = parEtu.get(id);
        const abs = ps.filter((p) => !p.present);
        if (abs.length === 0) return null;
        const s = mapAbs.get(id);
        return {
          etudiant: mapEtu.get(id),
          seancesAbsentes: abs.length,
          seancesTotal: ps.length,
          journeeComplete: abs.length === ps.length,
          details: abs.map(detail),
          suivi: s && s.statut !== 'a_traiter'
            ? { statut: s.statut, note: s.note, traiteParNom: s.traiteParNom, traiteLe: s.traiteLe }
            : null
        };
      })
      .filter(Boolean)
      .sort((a, b) => (!!a.suivi - !!b.suivi) || a.etudiant.nomComplet.localeCompare(b.etudiant.nomComplet, 'fr'));

    // ----- Retards du jour + cumul de l'année -----
    const retards = idsRetard
      .filter((id) => mapEtu.has(id))
      .map((id) => {
        const ps = parEtu.get(id).filter((p) => p.present && p.retardMinutes > 0);
        const c = mapCompte.get(id);
        const s = mapRet.get(id);
        const total = c?.total || 0;
        const traiteJusqua = s?.traiteJusqua || 0;
        return {
          etudiant: mapEtu.get(id),
          details: ps.map((p) => ({
            ...detail(p),
            minutes: p.retardSansDuree ? 0 : p.retardMinutes,
            sansDuree: !!p.retardSansDuree
          })),
          total,
          enAttente: total > traiteJusqua,
          suggestion: suggestionRetard(total),
          derniereAction: s?.actions?.length ? s.actions[s.actions.length - 1] : null
        };
      })
      .sort((a, b) => (b.enAttente - a.enAttente) || (b.total - a.total) ||
                      nomDe(String(a.etudiant._id)).localeCompare(nomDe(String(b.etudiant._id)), 'fr'));

    // ----- Autres jours avec des absences encore non validées (30 derniers jours) -----
    const depuisAtt = new Date(Date.now() - 32 * 86400000);
    const absRows = await Presence.find({ present: false, dateSession: { $gte: depuisAtt } })
      .select('etudiant dateSession').lean();

    const paires = new Map();
    for (const p of absRows) {
      const j = jourMaroc(p.dateSession);
      if (j <= aujourdhui) paires.set(`${p.etudiant}|${j}`, { etudiant: String(p.etudiant), jour: j });
    }
    const idsAtt = [...new Set([...paires.values()].map((v) => v.etudiant))];
    const [etuOk, traites] = idsAtt.length
      ? await Promise.all([
          Etudiant.find({ _id: { $in: idsAtt }, hidden: { $ne: true } }).select('_id').lean(),
          SuiviAbsence.find({
            etudiant: { $in: idsAtt },
            dateAbsence: { $gte: jourMaroc(depuisAtt) },
            statut: { $ne: 'a_traiter' }
          }).select('etudiant dateAbsence').lean()
        ])
      : [[], []];
    const okSet = new Set(etuOk.map((e) => String(e._id)));
    const traiteSet = new Set(traites.map((t) => `${t.etudiant}|${t.dateAbsence}`));

    const parJour = {};
    for (const [k, v] of paires) {
      if (!okSet.has(v.etudiant) || traiteSet.has(k)) continue;
      parJour[v.jour] = (parJour[v.jour] || 0) + 1;
    }
    const joursEnAttente = Object.entries(parJour)
      .map(([jour, nb]) => ({ jour, nb }))
      .sort((a, b) => b.jour.localeCompare(a.jour));

    res.json({
      date,
      aujourdhui,
      nbPresencesJour: sessions.length, // 0 = aucune présence saisie ce jour-là
      absences,
      retards,
      joursEnAttente
    });
  } catch (err) {
    console.error('❌ GET suivi jour:', err);
    res.status(500).json({ error: err.message });
  }
});
}
