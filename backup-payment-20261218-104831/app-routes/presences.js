
exports.get5189 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/presences', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const data = await Presence.find()
      .populate({
        path: 'etudiant',
        select: 'nomComplet telephoneMere telephonePere email codeMassar'
      })
      .lean(); // Utiliser lean() pour de meilleures performances

    res.json(data);
  } catch (err) {
    console.error('Erreur récupération présences:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get5361 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/presences/stats/:etudiantId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { etudiantId } = req.params;
    
    const allPresences = await Presence.find({ etudiant: etudiantId });
    
    const stats = {
      totalSessions: allPresences.length,
      nbAbsences: allPresences.filter(p => !p.present).length,
      nbRetards: allPresences.filter(p => p.present && p.retardMinutes > 0).length,
      nbPresences: allPresences.filter(p => p.present && p.retardMinutes === 0).length,
      tauxPresence: allPresences.length > 0 
        ? Math.round((allPresences.filter(p => p.present).length / allPresences.length) * 100) 
        : 0
    };
    
    res.json(stats);
  } catch (err) {
    console.error('Erreur calcul stats:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get5387 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/presences/export-data', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { date, professeur, periode } = req.query;
    
    // Construire le filtre
    const filter = {};
    if (date) {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setHours(23, 59, 59, 999);
      filter.dateSession = { $gte: startDate, $lte: endDate };
    }
    if (professeur) filter.nomProfesseur = professeur;
    if (periode && periode !== 'all') filter.periode = periode;
    
    // Récupérer les données avec statistiques
    const presences = await Presence.find(filter)
      .populate({
        path: 'etudiant',
        select: 'nomComplet telephoneMere telephonePere email codeMassar'
      })
      .lean();
    
    // Calculer les statistiques pour chaque étudiant unique
    const etudiantsIds = [...new Set(presences.map(p => p.etudiant?._id?.toString()))];
    const statsMap = {};
    
    for (const etudiantId of etudiantsIds) {
      const etudiantPresences = await Presence.find({ etudiant: etudiantId });
      statsMap[etudiantId] = {
        nbAbsences: etudiantPresences.filter(p => !p.present).length,
        nbRetards: etudiantPresences.filter(p => p.present && p.retardMinutes > 0).length
      };
    }
    
    // Enrichir les données
    const enrichedData = presences.map(p => ({
      ...p,
      stats: statsMap[p.etudiant?._id?.toString()] || { nbAbsences: 0, nbRetards: 0 }
    }));
    
    res.json(enrichedData);
  } catch (err) {
    console.error('Erreur export data:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put8609 = function({ app, authProfesseur, Presence }){
app.put('/api/presences/:id', authProfesseur, async (req, res) => {
  try {
    const { id } = req.params;
    const { present, retardMinutes, remarque } = req.body;

    const presence = await Presence.findOne({ _id: id, creePar: req.professeurId });

    if (!presence) {
      return res.status(404).json({ message: 'Présence non trouvée ou non autorisée.' });
    }

    if (present !== undefined) {
      presence.present = present;
    }

    if (retardMinutes !== undefined) {
      presence.retardMinutes = Math.min(Math.max(retardMinutes, 0), 60);
      if (retardMinutes > 0) {
        presence.present = true; // Si retard, alors présent
      }
    }

    if (remarque !== undefined) {
      presence.remarque = remarque;
    }

    await presence.save();
    await presence.populate('etudiant', 'nomComplet');

    res.json(presence);
  } catch (err) {
    console.error('Erreur mise à jour présence:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.post8648 = function({ app, authProfesseur, normaliserPeriode, Professeur, Etudiant, Presence, notificationQueue, estimerEnvoi }){
app.post('/api/presences', authProfesseur, async (req, res) => {
  try {
    const {
      etudiant,
      cours,
      dateSession,
      present,
      retardMinutes,
      remarque,
      heure,
      periode
    } = req.body;

    const periodeNotif = normaliserPeriode(periode); // 🆕

    console.log(`\n${'='.repeat(60)}`);
    console.log(`📋 REQUÊTE PRÉSENCE REÇUE`);
    console.log(`   Étudiant: ${etudiant}`);
    console.log(`   Cours: ${cours}`);
    console.log(`   Date: ${dateSession}`);
    console.log(`   Heure: ${heure}`);
    console.log(`   Période: ${periode} → ${periodeNotif || '(vide)'}`);
    console.log(`${'='.repeat(60)}\n`);

    // Vérifier que ce professeur enseigne ce cours
    const prof = await Professeur.findById(req.professeurId);
    if (!prof) { // 🆕 évite un crash si le prof n'existe plus
      return res.status(401).json({ message: 'Professeur introuvable.' });
    }
    if (!prof.cours.includes(cours)) {
      return res.status(403).json({
        message: 'Vous ne pouvez pas marquer la présence pour ce cours.'
      });
    }

    // Récupérer les données de l'étudiant
    const etudiantData = await Etudiant.findById(etudiant);
    if (!etudiantData) {
      return res.status(404).json({ message: 'Étudiant non trouvé.' });
    }

    // Chercher une présence existante (même date/heure/période)
    const existingPresence = await Presence.findOne({
      etudiant: etudiant,
      cours: cours,
      dateSession: new Date(dateSession),
      heure: heure,
      periode: periode,
      creePar: req.professeurId
    });

    let finalPresent = present || false;
    let finalRetardMinutes = 0;
    let typeNotif = null;            // 🆕 'retard' | 'absence' | null
    let isUpdate = !!existingPresence;

    // ========================================
    // Déterminer le cas (retard / absence / présent)
    // ========================================
    if (retardMinutes && retardMinutes > 0) {
      finalPresent = true;
      finalRetardMinutes = Math.min(retardMinutes, 60);
      typeNotif = 'retard';
      console.log(`🟡 CAS RETARD: ${finalRetardMinutes} min | Période: ${periodeNotif}`);
    } else if (!present) {
      finalPresent = false;
      finalRetardMinutes = 0;
      typeNotif = 'absence';
      console.log(`🔴 CAS ABSENCE | Période: ${periodeNotif}`);
    } else {
      finalPresent = true;
      finalRetardMinutes = 0;
      console.log(`✅ CAS PRÉSENT - Pas de notification`);
    }

    // ========================================
    // 🆕 1) D'ABORD sauvegarder la présence
    //    (avant, une erreur de queue empêchait l'enregistrement de la présence)
    // ========================================
    let presence;

    if (existingPresence) {
      console.log(`🔄 MISE À JOUR présence existante`);
      existingPresence.present = finalPresent;
      existingPresence.retardMinutes = finalRetardMinutes;
      existingPresence.remarque = remarque;
      existingPresence.matiere = prof.matiere;
      existingPresence.nomProfesseur = prof.nom;
      presence = await existingPresence.save();
    } else {
      console.log(`➕ CRÉATION nouvelle présence`);
      presence = new Presence({
        etudiant,
        cours,
        dateSession: new Date(dateSession),
        present: finalPresent,
        retardMinutes: finalRetardMinutes,
        remarque,
        heure,
        periode,
        creePar: req.professeurId,
        matiere: prof.matiere,
        nomProfesseur: prof.nom
      });
      await presence.save();
    }

    // ========================================
    // 🆕 2) ENSUITE la notification (seulement si NOUVELLE présence, comme avant)
    //    Une erreur ici ne fait plus échouer la route.
    // ========================================
    let notification = {
      statut: isUpdate ? 'mise_a_jour' : 'aucune',
      message: isUpdate
        ? 'Présence mise à jour (pas de notification pour mise à jour)'
        : "Étudiant présent à l'heure"
    };

    if (typeNotif && !existingPresence) {
      try {
        const options = {
          remarque: remarque || '',
          periode: periodeNotif,
          creePar: req.professeurId
        };
        if (typeNotif === 'retard') options.retardMinutes = finalRetardMinutes;

        const queueInfo = await notificationQueue.ajouterNotification(
          typeNotif,
          etudiantData,
          cours,
          dateSession,
          options
        );

        if (queueInfo.merged) {
          // 🆕 le cours a été ajouté au message déjà en attente (1 seul message aux parents)
          notification = {
            statut: 'fusionne',
            message: queueInfo.message,
            positionQueue: queueInfo.positionQueue,
            periode: periodeNotif
          };
        } else if (queueInfo.duplicate) {
          // 🆕 déjà en file, ou parents déjà notifiés pour cette période
          notification = {
            statut: queueInfo.dejaNotifie ? 'deja_notifie' : 'deja_en_file',
            message: queueInfo.message,
            periode: periodeNotif
          };
        } else {
          const est = estimerEnvoi(queueInfo.positionQueue);
          notification = {
            statut: 'en_file',
            message: "Notification ajoutée à la file d'attente",
            positionQueue: queueInfo.positionQueue,
            estimationEnvoi: est.texte,
            risqueExpiration: est.risqueExpiration,
            periode: periodeNotif
          };
        }
      } catch (errQueue) {
        console.error('⚠️ Présence enregistrée mais notification NON ajoutée:', errQueue.message);
        notification = {
          statut: 'erreur_notification',
          message: 'Présence enregistrée, mais la notification WhatsApp a échoué (à renvoyer).'
        };
      }
    }

    const response = {
      success: true,
      presence,
      action: isUpdate ? 'updated' : 'created',
      notification
    };

    console.log(`📤 RÉPONSE: ${response.action} | notification: ${notification.statut} | période: ${periodeNotif}`);
    console.log(`${'='.repeat(60)}\n`);

    res.status(201).json(response);

  } catch (err) {
    console.error('\n❌ ERREUR:');
    console.error(err);
    console.error(`${'='.repeat(60)}\n`);

    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});
}

exports.delete8863 = function({ app, authProfesseur, Presence }){
app.delete('/api/presences/cleanup', authProfesseur, async (req, res) => {
  try {
    const result = await Presence.deleteMany({
      creePar: req.professeurId,
      createdAt: {
        $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) // Plus de 24h
      }
    });

    res.json({
      success: true,
      message: `${result.deletedCount} presences supprimées`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});
}

exports.put9066 = function({ app, authProfesseur, Presence, Professeur }){
app.put('/api/presences/:id', authProfesseur, async (req, res) => {
  try {
    const { id } = req.params;
    const { present, retardMinutes, remarque } = req.body;

    const presence = await Presence.findById(id);
    if (!presence) {
      return res.status(404).json({ message: '❌ Présence non trouvée.' });
    }

    // ✅ تحقق أن الأستاذ يملك الصلاحية
    const prof = await Professeur.findById(req.professeurId);
    if (!prof.cours.includes(presence.cours)) {
      return res.status(403).json({ message: '❌ Accès non autorisé.' });
    }

    // 🆕 Logique de mise à jour
    if (retardMinutes && retardMinutes > 0) {
      presence.present = true; // En retard = présent
      presence.retardMinutes = Math.min(retardMinutes, 60);
    } else if (present) {
      presence.present = true;
      presence.retardMinutes = 0; // Pas de retard
    } else {
      presence.present = false;
      presence.retardMinutes = 0; // Absent = pas de retard
    }

    if (remarque !== undefined) {
      presence.remarque = remarque;
    }

    await presence.save();
    res.json(presence);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.delete9106 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.delete('/api/presences/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    
    const presence = await Presence.findById(id);
    if (!presence) {
      return res.status(404).json({ message: 'Présence non trouvée.' });
    }

    await Presence.findByIdAndDelete(id);
    res.json({ message: 'Présence supprimée avec succès.' });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.post9342 = function({ app, authProfesseur, Professeur, Presence }){
app.post('/api/presences/batch', authProfesseur, async (req, res) => {
  try {
    const { cours, dateSession, periode, presences } = req.body;
    // presences = [{ etudiant: "id", present: true, retardMinutes: 5 }, ...]

    const prof = await Professeur.findById(req.professeurId);
    if (!prof.cours.includes(cours)) {
      return res.status(403).json({ message: '❌ Accès non autorisé à ce cours.' });
    }

    const resultats = [];

    for (const data of presences) {
      let finalPresent = data.present || false;
      let finalRetardMinutes = 0;

      if (data.retardMinutes && data.retardMinutes > 0) {
        finalPresent = true;
        finalRetardMinutes = Math.min(data.retardMinutes, 60);
      } else if (data.present) {
        finalRetardMinutes = 0;
      }

      const presence = new Presence({
        etudiant: data.etudiant,
        cours,
        dateSession: new Date(dateSession),
        present: finalPresent,
        retardMinutes: finalRetardMinutes,
        remarque: data.remarque,
        periode,
        creePar: req.professeurId,
        matiere: prof.matiere,
        nomProfesseur: prof.nom
      });

      await presence.save();
      resultats.push(presence);
    }

    res.status(201).json({
      message: `✅ ${resultats.length} présences enregistrées`,
      presences: resultats
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9414 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/presences/:etudiantId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const result = await Presence.find({ etudiant: req.params.etudiantId }).sort({ dateSession: -1 });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9439 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/presences/etudiant/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const presences = await Presence.find({ etudiant: req.params.id }).sort({ dateSession: -1 });
    res.json(presences);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9557 = function({ app, authAdminOrInscripteurOrPaiementManager, Presence }){
app.get('/api/presences/student/:studentId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { studentId } = req.params;
    
    const presences = await Presence.find({ etudiant: studentId })
      .populate('etudiant', 'nomComplet nom email cours')
      .sort({ dateSession: -1 });

    res.json(presences);
  } catch (err) {
    console.error('Erreur historique étudiant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.post9601 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur, Presence }){
app.post('/api/presences/manuel', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { 
      professeurId,
      etudiant, 
      cours, 
      dateSession, 
      present,
      retardMinutes,
      remarque, 
      heure, 
      periode 
    } = req.body;

    // Vérifier que le professeur existe et enseigne ce cours
    const prof = await Professeur.findById(professeurId);
    if (!prof) {
      return res.status(404).json({ message: 'Professeur introuvable.' });
    }
    
    if (!prof.cours.includes(cours)) {
      return res.status(403).json({ message: 'Ce professeur n\'enseigne pas ce cours.' });
    }

    // Vérifier si déjà enregistré
    const existingPresence = await Presence.findOne({
      etudiant: etudiant,
      cours: cours,
      dateSession: new Date(dateSession),
      heure: heure,
      periode: periode
    });

    if (existingPresence) {
      return res.status(409).json({ 
        message: 'Cet étudiant est déjà enregistré pour cette séance.' 
      });
    }

    // Logique retard
    let finalPresent = present || false;
    let finalRetardMinutes = 0;

    if (retardMinutes && retardMinutes > 0) {
      finalPresent = true;
      finalRetardMinutes = Math.min(retardMinutes, 60);
    } else if (present) {
      finalRetardMinutes = 0;
    }

    // Créer présence avec creePar = admin/inscripteur actuel
    const presence = new Presence({
      etudiant,
      cours,
      dateSession: new Date(dateSession),
      present: finalPresent,
      retardMinutes: finalRetardMinutes,
      remarque,
      heure,
      periode,
      creePar: req.userId, // ID de l'admin/inscripteur
      matiere: prof.matiere,
      nomProfesseur: prof.nom   
    });

    await presence.save();
    res.status(201).json(presence);

  } catch (err) {
    console.error('Erreur:', err);
    res.status(500).json({ error: err.message });
  }
});
}
