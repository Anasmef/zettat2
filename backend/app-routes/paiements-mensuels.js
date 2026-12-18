
exports.get11354 = function({ app, authInscripteur, Etudiant }){
app.get('/api/paiements-mensuels/etudiants', authInscripteur, async (req, res) => {
  try {
    const { anneeScolaire } = req.query;
    const annee = anneeScolaire || '2025/2026';

    // Récupérer tous les étudiants visibles avec leurs paiements
    const etudiants = await Etudiant.aggregate([
      { $match: { 
        hidden: { $ne: true },
        actif: true,
        anneeScolaire: annee 
      }},
      { $lookup: {
        from: 'payments',
        let: { etudiantId: '$_id' },
        pipeline: [
          { $match: { 
            $expr: { $eq: ['$etudiant', '$$etudiantId'] },
            anneeScolaire: annee,
            type: 'mensuel'
          }},
          { $unwind: '$moisConcernes' },
          { $group: {
            _id: '$moisConcernes.mois',
            nomMois: { $first: '$moisConcernes.nomMois' },
            montantDu: { $first: '$moisConcernes.montantDu' },
            montantPaye: { $sum: '$moisConcernes.montantPaye' },
            montantRestant: { $sum: '$moisConcernes.montantRestant' },
            payeComplet: { 
              $max: { 
                $cond: [{ $eq: ['$moisConcernes.montantRestant', 0] }, true, false] 
              } 
            }
          }},
          { $sort: { '_id': 1 } }
        ],
        as: 'paiementsMensuels'
      }},
      { $project: {
        nomComplet: 1,
        cours: 1,
        mensualite: 1,
        fraisInscription: 1,
        fraisInscriptionMontantPaye: 1,
        fraisInscriptionPaye: 1,
        fraisInscriptionTypePaiement: 1,
        paiementsMensuels: 1,
        telephoneEtudiant: 1,
        email: 1
      }}
    ]);

    // Organiser les données par mois (10 mois scolaires)
    const moisScolaires = [
      { mois: '2025-09', nom: 'Septembre', index: 0 },
      { mois: '2025-10', nom: 'Octobre', index: 1 },
      { mois: '2025-11', nom: 'Novembre', index: 2 },
      { mois: '2025-12', nom: 'Décembre', index: 3 },
      { mois: '2026-01', nom: 'Janvier', index: 4 },
      { mois: '2026-02', nom: 'Février', index: 5 },
      { mois: '2026-03', nom: 'Mars', index: 6 },
      { mois: '2026-04', nom: 'Avril', index: 7 },
      { mois: '2026-05', nom: 'Mai', index: 8 },
      { mois: '2026-06', nom: 'Juin', index: 9 }
    ];

    const etudiantsAvecPaiements = etudiants.map(etudiant => {
      // Créer un tableau de 10 mois avec les données
      const mois = moisScolaires.map(ms => {
        // Trouver le paiement pour ce mois
        const paiementMois = etudiant.paiementsMensuels?.find(p => p._id === ms.mois);
        
        const montantDu = etudiant.mensualite || 0;
        const montantPaye = paiementMois?.montantPaye || 0;
        const montantRestant = paiementMois?.montantRestant || montantDu;
        
        return {
          ...ms,
          montantDu,
          montantPaye,
          montantRestant,
          payeComplet: paiementMois?.payeComplet || false,
          statut: montantPaye >= montantDu ? 'Payé' : montantPaye > 0 ? 'Partiel' : 'Non payé'
        };
      });

      // Calculer les totaux
      const totalDu = mois.reduce((sum, m) => sum + m.montantDu, 0);
      const totalPaye = mois.reduce((sum, m) => sum + m.montantPaye, 0);
      const totalRestant = totalDu - totalPaye;

      // Calculer les frais d'inscription
      const fraisInscriptionRestant = Math.max(
        0, 
        (etudiant.fraisInscription || 0) - (etudiant.fraisInscriptionMontantPaye || 0)
      );

      return {
        ...etudiant,
        mois,
        totalDu,
        totalPaye,
        totalRestant,
        fraisInscription: etudiant.fraisInscription || 0,
        fraisInscriptionMontantPaye: etudiant.fraisInscriptionMontantPaye || 0,
        fraisInscriptionRestant,
        fraisInscriptionPaye: etudiant.fraisInscriptionPaye || false,
        fraisInscriptionTypePaiement: etudiant.fraisInscriptionTypePaiement || 'Cash'
      };
    });

    res.json({
      success: true,
      etudiants: etudiantsAvecPaiements,
      anneeScolaire: annee,
      moisScolaires: moisScolaires.map(ms => ms.nom)
    });

  } catch (err) {
    console.error('Erreur récupération étudiants mensuels:', err);
    res.status(500).json({ 
      success: false,
      message: 'Erreur serveur',
      error: err.message 
    });
  }
});
}

exports.get11485 = function({ app, authInscripteur, Etudiant, Payment }){
app.get('/api/paiements-mensuels/etudiant/:id', authInscripteur, async (req, res) => {
  try {
    const { id } = req.params;
    const { anneeScolaire } = req.query;
    const annee = anneeScolaire || '2025/2026';

    // Récupérer l'étudiant avec tous les détails
    const etudiant = await Etudiant.findById(id).lean();
    if (!etudiant) {
      return res.status(404).json({ 
        success: false,
        message: 'Étudiant non trouvé' 
      });
    }

    // Récupérer tous les paiements de cet étudiant
    const paiementsMensuels = await Payment.getPaiementsParMois(id, annee);
    const paiementsFraisInscription = await Payment.getFraisInscription(id, annee);
    
    // Récupérer l'historique complet des paiements
    const historiqueComplet = await Payment.find({
      etudiant: id,
      anneeScolaire: annee
    })
    .sort({ createdAt: -1 })
    .populate('creeParInscripteur', 'nom prenom')
    .populate('creeParAdmin', 'nom prenom')
    .lean();

    // Organiser les mois scolaires
    const moisScolaires = [
      { mois: '2025-09', nom: 'Septembre', index: 0 },
      { mois: '2025-10', nom: 'Octobre', index: 1 },
      { mois: '2025-11', nom: 'Novembre', index: 2 },
      { mois: '2025-12', nom: 'Décembre', index: 3 },
      { mois: '2026-01', nom: 'Janvier', index: 4 },
      { mois: '2026-02', nom: 'Février', index: 5 },
      { mois: '2026-03', nom: 'Mars', index: 6 },
      { mois: '2026-04', nom: 'Avril', index: 7 },
      { mois: '2026-05', nom: 'Mai', index: 8 },
      { mois: '2026-06', nom: 'Juin', index: 9 }
    ];

    const mois = moisScolaires.map(ms => {
      const paiementMois = paiementsMensuels.find(p => p._id === ms.mois);
      
      const montantDu = etudiant.mensualite || 0;
      const montantPaye = paiementMois?.montantPaye || 0;
      const montantRestant = paiementMois?.montantRestant || montantDu;
      
      return {
        ...ms,
        montantDu,
        montantPaye,
        montantRestant,
        payeComplet: paiementMois?.payeComplet || false,
        statut: montantPaye >= montantDu ? 'Payé' : montantPaye > 0 ? 'Partiel' : 'Non payé',
        paiements: historiqueComplet.filter(p => 
          p.moisConcernes?.some(mc => mc.mois === ms.mois)
        ).map(p => ({
          _id: p._id,
          montant: p.moisConcernes.find(mc => mc.mois === ms.mois)?.montantPaye || 0,
          date: p.createdAt,
          typePaiement: p.typePaiement,
          numeroCheque: p.numeroCheque,
          statutCheque: p.statutCheque,
          note: p.note
        }))
      };
    });

    // Calculer les totaux
    const totalDu = mois.reduce((sum, m) => sum + m.montantDu, 0);
    const totalPaye = mois.reduce((sum, m) => sum + m.montantPaye, 0);
    const totalRestant = totalDu - totalPaye;

    // Statistiques des frais d'inscription
    const fraisInscriptionRestant = Math.max(
      0, 
      (etudiant.fraisInscription || 0) - (etudiant.fraisInscriptionMontantPaye || 0)
    );

    res.json({
      success: true,
      etudiant: {
        ...etudiant,
        mois,
        totalDu,
        totalPaye,
        totalRestant,
        fraisInscription: etudiant.fraisInscription || 0,
        fraisInscriptionMontantPaye: etudiant.fraisInscriptionMontantPaye || 0,
        fraisInscriptionRestant,
        fraisInscriptionPaye: etudiant.fraisInscriptionPaye || false,
        fraisInscriptionTypePaiement: etudiant.fraisInscriptionTypePaiement || 'Cash'
      },
      historiqueComplet,
      paiementsFraisInscription,
      statistiques: await Payment.getStatistiquesEtudiant(id, annee)
    });

  } catch (err) {
    console.error('Erreur détails étudiant:', err);
    res.status(500).json({ 
      success: false,
      message: 'Erreur serveur',
      error: err.message 
    });
  }
});
}

exports.post11599 = function({ app, authInscripteur, Etudiant, Payment }){
app.post('/api/paiements-mensuels/ajouter', authInscripteur, async (req, res) => {
  try {
    const {
      etudiantId,
      montantPaye,
      typePaiement,
      moisIndex,
      note,
      anneeScolaire,
      numeroCheque,
      banque,
      dateEcheance
    } = req.body;

    // Validation
    if (!etudiantId || !montantPaye || !typePaiement || moisIndex === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Champs obligatoires manquants'
      });
    }

    // Vérifier que l'étudiant existe
    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({
        success: false,
        message: 'Étudiant non trouvé'
      });
    }

    // Mapper l'index du mois au format YYYY-MM
    const moisMap = {
      0: '2025-09', 1: '2025-10', 2: '2025-11', 3: '2025-12',
      4: '2026-01', 5: '2026-02', 6: '2026-03', 7: '2026-04',
      8: '2026-05', 9: '2026-06'
    };

    const nomMoisMap = {
      0: 'Septembre 2025', 1: 'Octobre 2025', 2: 'Novembre 2025', 3: 'Décembre 2025',
      4: 'Janvier 2026', 5: 'Février 2026', 6: 'Mars 2026', 7: 'Avril 2026',
      8: 'Mai 2026', 9: 'Juin 2026'
    };

    const moisCode = moisMap[moisIndex];
    const nomMois = nomMoisMap[moisIndex];
    
    if (!moisCode) {
      return res.status(400).json({
        success: false,
        message: 'Mois invalide'
      });
    }

    const montantDu = etudiant.mensualite || 0;
    const montantPayeNum = parseFloat(montantPaye);
    
    if (montantPayeNum <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Le montant payé doit être supérieur à 0'
      });
    }

    // Vérifier si un paiement existe déjà pour ce mois
    const paiementExistant = await Payment.findOne({
      etudiant: etudiantId,
      anneeScolaire: anneeScolaire || '2025/2026',
      type: 'mensuel',
      'moisConcernes.mois': moisCode
    });

    let payment;

    if (paiementExistant) {
      // Mettre à jour le paiement existant
      await paiementExistant.ajouterPaiementMois(
        paiementExistant.moisConcernes.findIndex(mc => mc.mois === moisCode),
        montantPayeNum
      );
      payment = paiementExistant;
    } else {
      // Créer un nouveau paiement
      const moisDebut = new Date(moisCode + '-01');
      const montantRestant = Math.max(0, montantDu - montantPayeNum);

      const paymentData = {
        etudiant: etudiantId,
        montantTotal: montantDu,
        montantPaye: montantPayeNum,
        montantRestant: montantRestant,
        typePaiement,
        type: 'mensuel',
        moisConcernes: [{
          mois: moisCode,
          nomMois: nomMois,
          montantDu: montantDu,
          montantPaye: montantPayeNum,
          montantRestant: montantRestant,
          payeComplet: montantRestant === 0
        }],
        moisDebut: moisDebut,
        nombreMois: 1,
        cours: etudiant.cours,
        note: note || `Paiement mensuel pour ${nomMois}`,
        anneeScolaire: anneeScolaire || '2025/2026',
        creeParInscripteur: req.inscripteurId
      };

      // Ajouter infos chèque si nécessaire
      if (typePaiement === 'Chèque') {
        paymentData.numeroCheque = numeroCheque;
        paymentData.banque = banque || '';
        paymentData.dateEcheance = dateEcheance ? new Date(dateEcheance) : null;
        paymentData.statutCheque = 'En attente';
      }

      payment = await Payment.create(paymentData);
    }

    res.status(201).json({
      success: true,
      message: 'Paiement ajouté avec succès',
      payment
    });

  } catch (err) {
    console.error('Erreur ajout paiement:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.put11738 = function({ app, authInscripteur, Etudiant, Payment }){
app.put('/api/paiements-mensuels/etudiant/:id/mensualite', authInscripteur, async (req, res) => {
  try {
    const { id } = req.params;
    const { mensualite } = req.body;

    if (mensualite === undefined || mensualite < 0) {
      return res.status(400).json({
        success: false,
        message: 'Mensualité invalide'
      });
    }

    const etudiant = await Etudiant.findById(id);
    if (!etudiant) {
      return res.status(404).json({
        success: false,
        message: 'Étudiant non trouvé'
      });
    }

    // Mettre à jour la mensualité
    etudiant.mensualite = parseFloat(mensualite);
    await etudiant.save();

    // Mettre à jour les paiements existants pour les mois non payés
    const paiements = await Payment.find({
      etudiant: id,
      type: 'mensuel',
      anneeScolaire: etudiant.anneeScolaire
    });

    for (const paiement of paiements) {
      for (const mois of paiement.moisConcernes) {
        if (mois.montantRestant > 0) {
          mois.montantDu = parseFloat(mensualite);
          mois.montantRestant = Math.max(0, mois.montantDu - mois.montantPaye);
          mois.payeComplet = mois.montantRestant === 0;
        }
      }
      
      // Recalculer les totaux
      paiement.montantTotal = paiement.moisConcernes.reduce((sum, m) => sum + m.montantDu, 0);
      paiement.montantPaye = paiement.moisConcernes.reduce((sum, m) => sum + m.montantPaye, 0);
      paiement.montantRestant = paiement.moisConcernes.reduce((sum, m) => sum + m.montantRestant, 0);
      
      await paiement.save();
    }

    res.json({
      success: true,
      message: 'Mensualité mise à jour',
      etudiant,
      paiementsMisesAJour: paiements.length
    });

  } catch (err) {
    console.error('Erreur mise à jour mensualité:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.get11892 = function({ app, authInscripteur, Etudiant, Payment }){
app.get('/api/paiements-mensuels/statistiques', authInscripteur, async (req, res) => {
  try {
    const { anneeScolaire } = req.query;
    const annee = anneeScolaire || '2025/2026';

    // Utiliser la méthode statique du modèle
    const stats = await Etudiant.getStatistiquesPaiement();
    
    // Obtenir les statistiques supplémentaires
    const etudiants = await Etudiant.findVisible({ anneeScolaire: annee });
    const paiements = await Payment.find({ 
      anneeScolaire: annee,
      type: 'mensuel' 
    });

    // Calculer les totaux mensuels
    const totalMensualitesDues = etudiants.reduce((sum, e) => sum + ((e.mensualite || 0) * 10), 0);
    const totalPaye = paiements.reduce((sum, p) => sum + p.montantPaye, 0);
    const totalRestant = totalMensualitesDues - totalPaye;

    // Statistiques par mois
    const moisStats = {};
    for (let i = 0; i < 10; i++) {
      const moisPaye = paiements.reduce((sum, p) => {
        const mois = p.moisConcernes?.find(mc => {
          const moisIndex = parseInt(mc.mois.split('-')[1]) - 9;
          return moisIndex === i;
        });
        return sum + (mois?.montantPaye || 0);
      }, 0);
      
      const moisDu = etudiants.reduce((sum, e) => sum + (e.mensualite || 0), 0);
      
      moisStats[i] = {
        du: moisDu,
        paye: moisPaye,
        reste: Math.max(0, moisDu - moisPaye),
        pourcentage: moisDu > 0 ? Math.round((moisPaye / moisDu) * 100) : 0
      };
    }

    res.json({
      success: true,
      statistiques: stats[0] || {},
      totauxMensuels: {
        totalMensualitesDues,
        totalPaye,
        totalRestant,
        pourcentagePaye: totalMensualitesDues > 0 
          ? Math.round((totalPaye / totalMensualitesDues) * 100) 
          : 0
      },
      moisStats,
      nombreEtudiants: etudiants.length,
      nombrePaiements: paiements.length
    });

  } catch (err) {
    console.error('Erreur statistiques:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.delete11962 = function({ app, authInscripteur, Payment }){
app.delete('/api/paiements-mensuels/:id', authInscripteur, async (req, res) => {
  try {
    const { id } = req.params;

    const payment = await Payment.findById(id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Paiement non trouvé'
      });
    }

    // Vérifier les permissions (seulement créateur ou admin)
    if (payment.creeParInscripteur?.toString() !== req.inscripteurId && 
        !payment.creeParAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Non autorisé à supprimer ce paiement'
      });
    }

    await Payment.findByIdAndDelete(id);

    res.json({
      success: true,
      message: 'Paiement supprimé avec succès'
    });

  } catch (err) {
    console.error('Erreur suppression:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.get12003 = function({ app, authInscripteur, Payment }){
app.get('/api/paiements-mensuels/notifications/cheques', authInscripteur, async (req, res) => {
  try {
    const { type = 'expiring', jours = 7 } = req.query;

    let cheques;
    
    if (type === 'expired') {
      cheques = await Payment.getChequesExpires();
    } else {
      cheques = await Payment.getChequesExpiresSoon(parseInt(jours));
    }

    // Compter par statut
    const stats = {
      total: cheques.length,
      enAttente: cheques.filter(c => c.statutCheque === 'En attente').length,
      encaisses: cheques.filter(c => c.statutCheque === 'Encaissé').length,
      rejetes: cheques.filter(c => c.statutCheque === 'Rejeté').length,
      expires: cheques.filter(c => c.statutCheque === 'Expiré').length
    };

    res.json({
      success: true,
      type,
      cheques,
      stats,
      jours: type === 'expiring' ? jours : null
    });

  } catch (err) {
    console.error('Erreur notifications chèques:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.patch12045 = function({ app, authInscripteur, Payment }){
app.patch('/api/paiements-mensuels/cheques/:id/statut', authInscripteur, async (req, res) => {
  try {
    const { id } = req.params;
    const { statut } = req.body;

    const statutsValides = ['En attente', 'Encaissé', 'Rejeté', 'Expiré'];
    if (!statutsValides.includes(statut)) {
      return res.status(400).json({
        success: false,
        message: 'Statut invalide'
      });
    }

    const payment = await Payment.findById(id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Paiement non trouvé'
      });
    }

    if (payment.typePaiement !== 'Chèque') {
      return res.status(400).json({
        success: false,
        message: 'Ce n\'est pas un paiement par chèque'
      });
    }

    await payment.updateStatutCheque(statut);

    res.json({
      success: true,
      message: `Statut du chèque mis à jour: ${statut}`,
      payment
    });

  } catch (err) {
    console.error('Erreur mise à jour statut chèque:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.get12546 = function({ app, authInscripteur, Etudiant, Payment }){
app.get('/api/paiements-mensuels/rapport', authInscripteur, async (req, res) => {
  try {
    const { type, mois, anneeScolaire } = req.query;
    const annee = anneeScolaire || '2025/2026';

    const etudiants = await Etudiant.findVisible({ anneeScolaire: annee }).lean();
    
    let rapport = [];
    const moisNoms = ['Septembre', 'Octobre', 'Novembre', 'Décembre', 
                     'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin'];

    if (type === 'mensuel' && mois !== undefined) {
      const moisIndex = parseInt(mois);
      
      rapport = await Promise.all(
        etudiants.map(async (etudiant) => {
          const paiements = await Payment.find({
            etudiant: etudiant._id,
            anneeScolaire: annee,
            type: 'mensuel'
          });

          let montantPayeCeMois = 0;
          
          paiements.forEach(paiement => {
            paiement.moisConcernes?.forEach(mc => {
              const mcMoisIndex = parseInt(mc.mois.split('-')[1]) - 9;
              if (mcMoisIndex === moisIndex) {
                montantPayeCeMois += mc.montantPaye;
              }
            });
          });

          return {
            nomComplet: etudiant.nomComplet,
            cours: etudiant.cours?.join(', ') || etudiant.niveau || '—',
            mensualite: etudiant.mensualite || 0,
            montantPaye: montantPayeCeMois,
            montantRestant: Math.max(0, (etudiant.mensualite || 0) - montantPayeCeMois),
            statut: montantPayeCeMois >= (etudiant.mensualite || 0) ? 'Payé' : 
                    montantPayeCeMois > 0 ? 'Partiel' : 'Non payé'
          };
        })
      );
    } else if (type === 'frais-inscription') {
      rapport = etudiants.map(etudiant => ({
        nomComplet: etudiant.nomComplet,
        cours: etudiant.cours?.join(', ') || etudiant.niveau || '—',
        fraisTotal: etudiant.fraisInscription || 0,
        fraisPaye: etudiant.fraisInscriptionMontantPaye || 0,
        fraisRestant: Math.max(0, (etudiant.fraisInscription || 0) - (etudiant.fraisInscriptionMontantPaye || 0)),
        statut: etudiant.fraisInscriptionPaye ? 'Payé' : 'Non payé'
      }));
    }

    res.json({
      success: true,
      type,
      mois: type === 'mensuel' ? moisNoms[mois] : null,
      anneeScolaire: annee,
      rapport,
      totaux: {
        totalDu: rapport.reduce((sum, r) => sum + (r.mensualite || r.fraisTotal || 0), 0),
        totalPaye: rapport.reduce((sum, r) => sum + r.montantPaye || r.fraisPaye || 0, 0),
        totalRestant: rapport.reduce((sum, r) => sum + r.montantRestant || r.fraisRestant || 0, 0),
        nombreEtudiants: rapport.length
      }
    });

  } catch (err) {
    console.error('Erreur génération rapport:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}
