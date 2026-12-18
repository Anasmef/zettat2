
exports.post10151 = function({ app, authAdminOrInscripteurOrPaiementManager, Paiement, mettreAJourStatutPaiement }){
app.post('/api/paiements', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    // 🔍 DEBUG - Afficher ce qu'on reçoit
    console.log('🔍 Données reçues:', req.body);
    console.log('🔍 Admin ID:', req.admin?.id);
    
    // ✅ VALIDATION des champs requis
    const { etudiant, cours, moisDebut, nombreMois, montant } = req.body;
    
    if (!etudiant) {
      return res.status(400).json({ error: 'etudiant est requis' });
    }
    if (!cours) {
      return res.status(400).json({ error: 'cours est requis' });
    }
    if (!moisDebut) {
      return res.status(400).json({ error: 'moisDebut est requis' });
    }
    if (!nombreMois || nombreMois <= 0) {
      return res.status(400).json({ error: 'nombreMois doit être > 0' });
    }
    if (!montant || montant <= 0) {
      return res.status(400).json({ error: 'montant doit être > 0' });
    }

    // ✅ Créer le paiement
    const nouveauPaiement = new Paiement({
      etudiant,
      cours,
      moisDebut: new Date(moisDebut), // S'assurer que c'est une date
      nombreMois: parseInt(nombreMois), // S'assurer que c'est un nombre
      montant: parseFloat(montant), // S'assurer que c'est un nombre
      note: req.body.note || '',
      creePar: req.admin?.id
    });

    console.log('💾 Paiement à sauvegarder:', nouveauPaiement);
    
    const paiementSauvegarde = await nouveauPaiement.save();
    console.log('✅ Paiement sauvegardé:', paiementSauvegarde._id);
    
    // 🎯 AUTO UPDATE PAYÉ STATUS
    await mettreAJourStatutPaiement(etudiant);
    console.log('✅ Statut mis à jour pour étudiant:', etudiant);

    res.status(201).json({
      success: true,
      message: 'Paiement ajouté et statut mis à jour',
      paiement: paiementSauvegarde
    });

  } catch (err) {
    // 🚨 AFFICHER L'ERREUR COMPLÈTE
    console.error('❌ Erreur complète:', err);
    console.error('❌ Message:', err.message);
    console.error('❌ Stack:', err.stack);
    
    res.status(400).json({ 
      error: err.message,
      details: err.errors ? Object.keys(err.errors).map(key => ({
        field: key,
        message: err.errors[key].message
      })) : null
    });
  }
});
}

exports.get10534 = function({ app, authAdminOrInscripteurOrPaiementManager, Paiement }){
app.get('/api/paiements/etudiant/:etudiantId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const paiements = await Paiement.find({ etudiant: req.params.etudiantId });
    res.json(paiements);
  } catch (err) {
    res.status(500).json({ message: "Erreur lors de la récupération des paiements", error: err.message });
  }
});
}

exports.get10591 = function({ app, authAdminOrInscripteurOrPaiementManager, Paiement }){
app.get('/api/paiements', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const paiements = await Paiement.find()
      .populate('etudiant', 'prenom nomDeFamille nomComplet telephoneEtudiant') // ✅ telephoneEtudiant
      .populate('creePar', 'nom');

    res.json(paiements);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get10603 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, Paiement }){
app.get('/api/paiements/exp', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiants = await Etudiant.find({ actif: true });
    const paiements = await Paiement.find({}).lean();

    const expires = [];

    for (const etudiant of etudiants) {
      if (!etudiant.cours || etudiant.cours.length === 0) continue;

      for (const nomCours of etudiant.cours) {
        const paiementsCours = paiements.filter(p =>
          p.etudiant?.toString() === etudiant._id.toString() &&
          p.cours.includes(nomCours)
        );

        const prixTotal = etudiant.prixTotal || 0;
        const montantPaye = paiementsCours.reduce((acc, p) => acc + (p.montant || 0), 0);
        const reste = Math.max(0, prixTotal - montantPaye);

        // ✅ Si l'étudiant a payé le prix complet, ne pas l'afficher dans les expirés
        if (reste <= 0) {
          continue; // Paiement complet, pas d'expiration
        }

        // ✅ Si aucun paiement, utiliser la date d'inscription comme référence
        if (paiementsCours.length === 0) {
          expires.push({
            etudiant: {
              _id: etudiant._id,
              prenom: etudiant.prenom,
              nomDeFamille: etudiant.nomDeFamille,
              nomComplet: etudiant.nomComplet,
              telephone: etudiant.telephone,
              email: etudiant.email,
              image: etudiant.image,
              actif: etudiant.actif
            },
            cours: nomCours,
            derniereFin: etudiant.dateInscription || etudiant.createdAt || new Date(), // ✅ Date d'inscription
            prixTotal,
            montantPaye: 0,
            reste: prixTotal,
            type: 'nouveau' // ✅ Pour identifier les nouveaux étudiants
          });
          continue;
        }

        // ✅ Si il y a des paiements mais pas complets
        paiementsCours.sort((a, b) => new Date(a.moisDebut) - new Date(b.moisDebut));

        const fusionnees = [];
        for (const paiement of paiementsCours) {
          const debut = new Date(paiement.moisDebut);
          const fin = new Date(paiement.moisDebut);
          fin.setMonth(fin.getMonth() + (paiement.nombreMois || 1));

          if (fusionnees.length === 0) {
            fusionnees.push({ debut, fin });
          } else {
            const derniere = fusionnees[fusionnees.length - 1];
            const unJourApres = new Date(derniere.fin);
            unJourApres.setDate(unJourApres.getDate() + 1);

            if (debut <= unJourApres) {
              derniere.fin = fin > derniere.fin ? fin : derniere.fin;
            } else {
              fusionnees.push({ debut, fin });
            }
          }
        }

        const dernierePeriode = fusionnees[fusionnees.length - 1];
        const maintenant = new Date();

        // ✅ Seulement si la période est expirée ET qu'il reste à payer
        if (reste > 0 && dernierePeriode.fin < maintenant) {
          expires.push({
            etudiant: {
              _id: etudiant._id,
              prenom: etudiant.prenom,
              nomDeFamille: etudiant.nomDeFamille,
              nomComplet: etudiant.nomComplet,
              telephone: etudiant.telephone,
              email: etudiant.email,
              image: etudiant.image,
              actif: etudiant.actif
            },
            cours: nomCours,
            derniereFin: dernierePeriode.fin,
            prixTotal,
            montantPaye,
            reste,
            type: 'expire' // ✅ Pour identifier les vrais expirés
          });
        }
      }
    }

    // Trier par nombre de jours expirés (les plus urgents en premier)
    expires.sort((a, b) => {
      const aJours = Math.ceil((new Date() - new Date(a.derniereFin)) / (1000 * 60 * 60 * 24));
      const bJours = Math.ceil((new Date() - new Date(b.derniereFin)) / (1000 * 60 * 60 * 24));
      return bJours - aJours;
    });

    res.json(expires);
  } catch (error) {
    console.error('Erreur paiements expirés:', error);
    res.status(500).json({
      message: 'Erreur serveur lors de la récupération des paiements expirés',
      error: error.message
    });
  }
});
}
