
exports.patch778 = function({ app, authSuiviAdmin, Presence, normaliserPeriode, notificationQueue }){
app.patch('/api/admin/presences/:id/statut', authSuiviAdmin, async (req, res) => {
  try {
    const { statut, retardMinutes, remarque, notifier } = req.body;

    if (!['present', 'retard', 'absent'].includes(statut)) {
      return res.status(400).json({ message: "statut doit être 'present', 'retard' ou 'absent'" });
    }

    const presence = await Presence.findById(req.params.id).populate('etudiant');
    if (!presence) return res.status(404).json({ message: 'Présence non trouvée.' });

    const ancien = {
      present: presence.present,
      retardMinutes: presence.retardMinutes || 0,
      sansDuree: !!presence.retardSansDuree
    };

    if (statut === 'retard') {
      // Minutes FACULTATIVES : si l'admin n'en écrit pas => "retard sans durée"
      // (on stocke 1 en interne pour que retardMinutes > 0 = retard dans tout le reste du système)
      const m = parseInt(retardMinutes, 10);
      presence.present = true;
      if (m > 0) {
        presence.retardMinutes = Math.min(m, 60);
        presence.retardSansDuree = false;
      } else {
        presence.retardMinutes = 1;
        presence.retardSansDuree = true;
      }
    } else if (statut === 'present') {
      presence.present = true;
      presence.retardMinutes = 0;
      presence.retardSansDuree = false;
    } else {
      presence.present = false;
      presence.retardMinutes = 0;
      presence.retardSansDuree = false;
    }
    if (remarque !== undefined) presence.remarque = remarque;

    await presence.save();

    const change = ancien.present !== presence.present ||
                   ancien.retardMinutes !== presence.retardMinutes ||
                   ancien.sansDuree !== !!presence.retardSansDuree;

    let notification = { statut: 'aucune' };
    if (notifier === true && change && statut !== 'present' && presence.etudiant) {
      const periode = typeof normaliserPeriode === 'function'
        ? normaliserPeriode(presence.periode) : presence.periode;
      const type = statut === 'retard' ? 'retard' : 'absence';
      const options = { remarque: presence.remarque || '', periode, creePar: req.adminId || null };
      if (type === 'retard') options.retardMinutes = presence.retardSansDuree ? 0 : presence.retardMinutes;

      setImmediate(async () => {
        try {
          await notificationQueue.ajouterNotification(
            type, presence.etudiant, presence.cours, presence.dateSession, options
          );
        } catch (e) {
          console.error('❌ [statut] Erreur notification:', e.message);
        }
      });
      notification = { statut: 'envoi_en_cours', type };
    }

    const fraiche = await Presence.findById(presence._id).lean();
    res.json({ success: true, presence: fraiche, notification });
  } catch (err) {
    console.error('❌ PATCH statut présence:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put9127 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence, notificationQueue }){
app.put('/api/admin/presences/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    const { present, retardMinutes, remarque } = req.body;

    // ✅ Convertir present en boolean (peut arriver comme string "true"/"false")
    const presentBool = present === true || present === 'true';

    // Trouver la présence + données étudiant
    const presence = await Presence.findById(id).populate('etudiant');
    if (!presence) {
      return res.status(404).json({ message: 'Présence non trouvée.' });
    }

    const etudiantData = presence.etudiant;
    const periode = presence.periode || '';

    // ── Sauvegarder l'ancien statut pour comparer ──
    const ancienStatut = {
      present: presence.present,
      retardMinutes: presence.retardMinutes
    };

    // ========================================
    // Mise à jour de la présence
    // ========================================
    if (retardMinutes && retardMinutes > 0) {
      // CAS RETARD avec minutes
      presence.present       = true;
      presence.retardMinutes = Math.max(15, Math.min(Number(retardMinutes), 60));

    } else if (presentBool) {
      // ✅ CAS ABSENT → PRÉSENT (sans retard spécifié)
      presence.present       = true;
      presence.retardMinutes = 15; // ✅ auto 15 min en BDD

    } else {
      // CAS ABSENT
      presence.present       = false;
      presence.retardMinutes = 0;
    }

    if (remarque !== undefined) {
      presence.remarque = remarque;
    }

    // ✅ UN SEUL save - tout est déjà correct ici
    await presence.save();

    // ── Nouveau statut après sauvegarde ──
    const nouveauStatut = {
      present:       presence.present,
      retardMinutes: presence.retardMinutes
    };

    const statutChange =
      ancienStatut.present       !== nouveauStatut.present ||
      ancienStatut.retardMinutes !== nouveauStatut.retardMinutes;

    // ========================================
    // LOGIQUE NOTIFICATIONS
    //
    //  absent  → présent (15min auto) : message RETARD 15 min
    //  absent  → retard X min         : message RETARD X min
    //  présent → absent               : message ABSENCE
    //  présent → retard               : message RETARD
    //  inchangé                       : rien
    // ========================================
    let typeNotif   = null;
    let retardFinal = nouveauStatut.retardMinutes;

    if (statutChange) {
      if (nouveauStatut.retardMinutes > 0) {
        // → Retard (avec minutes)
        typeNotif = 'retard';

      } else if (!nouveauStatut.present) {
        // → Absent
        typeNotif = 'absence';
      }
      // présent + retard=0 ne devrait plus arriver avec la logique ci-dessus
    }

    // ── Envoyer notification si nécessaire ──
    if (typeNotif) {
      setImmediate(async () => {
        try {
          if (typeNotif === 'retard') {
            console.log(`📤 [Admin] RETARD [${periode}] → ${etudiantData.nomComplet} (${retardFinal} min)`);
            await notificationQueue.ajouterNotification(
              'retard',
              etudiantData,
              presence.cours,
              presence.dateSession,
              {
                retardMinutes: retardFinal,
                remarque:      presence.remarque || '',
                periode:       periode,
                creePar:       req.adminId || null
              }
            );
          } else {
            console.log(`📤 [Admin] ABSENCE [${periode}] → ${etudiantData.nomComplet}`);
            await notificationQueue.ajouterNotification(
              'absence',
              etudiantData,
              presence.cours,
              presence.dateSession,
              {
                remarque: presence.remarque || '',
                periode:  periode,
                creePar:  req.adminId || null
              }
            );
          }
        } catch (notifErr) {
          console.error(`❌ [Admin] Erreur notification:`, notifErr.message);
        }
      });

      // ✅ Recharger depuis BDD → données fraîches (present=true, retardMinutes=15)
      const presenceFraiche = await Presence.findById(id);

      return res.json({
        success: true,
        presence: presenceFraiche,
        notification: {
          statut:  'envoi_en_cours',
          type:    typeNotif,
          periode: periode,
          message: typeNotif === 'retard'
            ? `Message retard (${retardFinal} min) [${periode}] envoyé aux parents`
            : `Message absence [${periode}] envoyé aux parents`
        }
      });
    }

    // Pas de notification
    const presenceFraiche = await Presence.findById(id);
    res.json({
      success:  true,
      presence: presenceFraiche,
      notification: {
        statut:  'aucune',
        message: 'Statut inchangé - pas de notification'
      }
    });

  } catch (err) {
    console.error('❌ Erreur PUT /api/admin/presences:', err.message);
    res.status(500).json({ error: err.message });
  }
});
}
