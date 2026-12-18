
exports.post3989 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.post('/api/professeurs/:id/retard', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { date, tempsRetard, cours, remarque } = req.body;
    
    if (!date || !tempsRetard) {
      return res.status(400).json({ message: 'Date et temps de retard sont requis' });
    }

    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    const retardData = {
      date: new Date(date),
      tempsRetard: parseInt(tempsRetard),
      cours: cours || '',
      remarque: remarque || '',
      signalePar: req.user.id,
      signaleParModel: 'Admin'
    };

    await professeur.ajouterRetard(retardData);
    
    res.json({ 
      message: 'Retard ajouté avec succès', 
      professeur: {
        id: professeur._id,
        nom: professeur.nom,
        statistiques: professeur.statistiques
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de l\'ajout du retard' });
  }
});
}

exports.post4027 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.post('/api/professeurs/:id/absence', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { date, cours, justifiee, raisonJustification, remarque } = req.body;
    
    if (!date) {
      return res.status(400).json({ message: 'Date est requise' });
    }

    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    const absenceData = {
      date: new Date(date),
      cours: cours || '',
      justifiee: justifiee || false,
      raisonJustification: justifiee ? raisonJustification || '' : '',
      remarque: remarque || '',
      signalePar: req.user.id,
      signaleParModel: 'Admin'
    };

    await professeur.ajouterAbsence(absenceData);
    
    res.json({ 
      message: 'Absence ajoutée avec succès', 
      professeur: {
        id: professeur._id,
        nom: professeur.nom,
        statistiques: professeur.statistiques
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de l\'ajout de l\'absence' });
  }
});
}

exports.delete4066 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.delete('/api/professeurs/:id/retard/:retardId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    professeur.retards = professeur.retards.filter(
      retard => retard._id.toString() !== req.params.retardId
    );

    await professeur.calculerStatistiques();
    
    res.json({ message: 'Retard supprimé avec succès' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la suppression du retard' });
  }
});
}

exports.delete4086 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.delete('/api/professeurs/:id/absence/:absenceId', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    professeur.absences = professeur.absences.filter(
      absence => absence._id.toString() !== req.params.absenceId
    );

    await professeur.calculerStatistiques();
    
    res.json({ message: 'Absence supprimée avec succès' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la suppression de l\'absence' });
  }
});
}

exports.get4106 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs/statistiques', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const totalProfesseurs = await Professeur.countDocuments({});
    const professeursActifs = await Professeur.countDocuments({ actif: true });
    
    const professeursAvecRetards = await Professeur.countDocuments({
      'statistiques.totalRetards': { $gt: 0 }
    });
    
    const professeursAvecAbsences = await Professeur.countDocuments({
      'statistiques.totalAbsences': { $gt: 0 }
    });

    // Calculer les totaux
    const pipeline = [
      {
        $group: {
          _id: null,
          totalRetards: { $sum: '$statistiques.totalRetards' },
          totalAbsences: { $sum: '$statistiques.totalAbsences' },
          totalTempsRetard: { $sum: '$statistiques.tempsRetardTotal' },
          totalAbsencesJustifiees: { $sum: '$statistiques.absencesJustifiees' }
        }
      }
    ];

    const [statistiques] = await Professeur.aggregate(pipeline);

    res.json({
      totalProfesseurs,
      professeursActifs,
      professeursAvecRetards,
      professeursAvecAbsences,
      totalRetards: statistiques?.totalRetards || 0,
      totalAbsences: statistiques?.totalAbsences || 0,
      totalTempsRetard: statistiques?.totalTempsRetard || 0,
      totalAbsencesJustifiees: statistiques?.totalAbsencesJustifiees || 0,
      totalAbsencesNonJustifiees: (statistiques?.totalAbsences || 0) - (statistiques?.totalAbsencesJustifiees || 0)
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors du calcul des statistiques' });
  }
});
}

exports.post4151 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur, nodemailer }){
app.post('/api/professeurs/:id/envoyer-stats', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    // Configuration du transporteur email (à adapter selon votre service)
    const transporter = nodemailer.createTransporter({
      service: 'gmail', // ou votre service email
      auth: {
        user: process.env.EMAIL_USER, // votre email
        pass: process.env.EMAIL_PASSWORD // votre mot de passe d'application
      }
    });

    // Formatage des données pour l'email
    const statsText = `
RAPPORT STATISTIQUES - ${professeur.nom}
==========================================

📊 RÉSUMÉ GÉNÉRAL:
• Total Retards: ${professeur.statistiques.totalRetards}
• Total Absences: ${professeur.statistiques.totalAbsences}
• Temps de retard total: ${professeur.statistiques.tempsRetardTotal} minutes
• Absences justifiées: ${professeur.statistiques.absencesJustifiees}
• Absences non justifiées: ${professeur.statistiques.totalAbsences - professeur.statistiques.absencesJustifiees}

⏰ DÉTAIL DES RETARDS:
${professeur.retards.map((retard, index) => 
  `${index + 1}. ${new Date(retard.date).toLocaleDateString('fr-FR')} - ${retard.tempsRetard}min - Cours: ${retard.cours || 'N/A'} - Remarque: ${retard.remarque || 'Aucune'}`
).join('\n') || 'Aucun retard enregistré'}

❌ DÉTAIL DES ABSENCES:
${professeur.absences.map((absence, index) => 
  `${index + 1}. ${new Date(absence.date).toLocaleDateString('fr-FR')} - Cours: ${absence.cours || 'N/A'} - ${absence.justifiee ? 'JUSTIFIÉE' : 'NON JUSTIFIÉE'} - Raison: ${absence.raisonJustification || absence.remarque || 'Aucune'}`
).join('\n') || 'Aucune absence enregistrée'}

Rapport généré le: ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}
    `;

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: 'teamofppt@gmail.com',
      subject: `📊 Statistiques Professeur - ${professeur.nom} - ${new Date().toLocaleDateString('fr-FR')}`,
      text: statsText,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb; border-bottom: 2px solid #3b82f6; padding-bottom: 10px;">
            📊 RAPPORT STATISTIQUES - ${professeur.nom}
          </h2>
          
          <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0;">📈 RÉSUMÉ GÉNÉRAL</h3>
            <ul style="list-style: none; padding: 0;">
              <li style="padding: 5px 0;"><strong>Total Retards:</strong> <span style="color: #dc2626;">${professeur.statistiques.totalRetards}</span></li>
              <li style="padding: 5px 0;"><strong>Total Absences:</strong> <span style="color: #dc2626;">${professeur.statistiques.totalAbsences}</span></li>
              <li style="padding: 5px 0;"><strong>Temps de retard total:</strong> <span style="color: #f59e0b;">${professeur.statistiques.tempsRetardTotal} minutes</span></li>
              <li style="padding: 5px 0;"><strong>Absences justifiées:</strong> <span style="color: #10b981;">${professeur.statistiques.absencesJustifiees}</span></li>
              <li style="padding: 5px 0;"><strong>Absences non justifiées:</strong> <span style="color: #dc2626;">${professeur.statistiques.totalAbsences - professeur.statistiques.absencesJustifiees}</span></li>
            </ul>
          </div>

          <div style="margin: 20px 0;">
            <h3 style="color: #1e40af;">⏰ DÉTAIL DES RETARDS</h3>
            ${professeur.retards.length > 0 ? 
              `<ol style="line-height: 1.6;">
                ${professeur.retards.map(retard => 
                  `<li style="margin: 10px 0; padding: 10px; background: #fef2f2; border-left: 4px solid #dc2626; border-radius: 4px;">
                    <strong>Date:</strong> ${new Date(retard.date).toLocaleDateString('fr-FR')}<br>
                    <strong>Temps:</strong> ${retard.tempsRetard} minutes<br>
                    <strong>Cours:</strong> ${retard.cours || 'N/A'}<br>
                    <strong>Remarque:</strong> ${retard.remarque || 'Aucune'}
                  </li>`
                ).join('')}
              </ol>` 
              : '<p style="color: #6b7280; font-style: italic;">Aucun retard enregistré</p>'
            }
          </div>

          <div style="margin: 20px 0;">
            <h3 style="color: #1e40af;">❌ DÉTAIL DES ABSENCES</h3>
            ${professeur.absences.length > 0 ? 
              `<ol style="line-height: 1.6;">
                ${professeur.absences.map(absence => 
                  `<li style="margin: 10px 0; padding: 10px; background: ${absence.justifiee ? '#f0fdf4' : '#fef2f2'}; border-left: 4px solid ${absence.justifiee ? '#10b981' : '#dc2626'}; border-radius: 4px;">
                    <strong>Date:</strong> ${new Date(absence.date).toLocaleDateString('fr-FR')}<br>
                    <strong>Cours:</strong> ${absence.cours || 'N/A'}<br>
                    <strong>Statut:</strong> <span style="color: ${absence.justifiee ? '#10b981' : '#dc2626'}; font-weight: bold;">${absence.justifiee ? 'JUSTIFIÉE' : 'NON JUSTIFIÉE'}</span><br>
                    <strong>Raison:</strong> ${absence.raisonJustification || absence.remarque || 'Aucune'}
                  </li>`
                ).join('')}
              </ol>` 
              : '<p style="color: #6b7280; font-style: italic;">Aucune absence enregistrée</p>'
            }
          </div>

          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; color: #6b7280; font-size: 14px;">
            Rapport généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
    res.json({ message: 'Statistiques envoyées par email avec succès' });
  } catch (err) {
    console.error('Erreur envoi email:', err);
    res.status(500).json({ message: 'Erreur lors de l\'envoi de l\'email' });
  }
});
}

exports.get4265 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs/filtre/:type', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    let query = {};
    
    switch (req.params.type) {
      case 'retards':
        query = { 'statistiques.totalRetards': { $gt: 0 } };
        break;
      case 'absences':
        query = { 'statistiques.totalAbsences': { $gt: 0 } };
        break;
      case 'actifs':
        query = { actif: true };
        break;
      case 'inactifs':
        query = { actif: false };
        break;
      default:
        query = {}; // tous
    }

    const professeurs = await Professeur.find(query)
      .select('nom email matiere cours actif retards absences statistiques')
      .lean();
    
    res.json(professeurs);
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors du filtrage' });
  }
});
}

exports.get4297 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs/:id/historique', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id)
      .populate('retards.signalePar', 'nom')
      .populate('absences.signalePar', 'nom')
      .lean();

    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    res.json({
      professeur: {
        nom: professeur.nom,
        email: professeur.email,
        matiere: professeur.matiere
      },
      retards: professeur.retards,
      absences: professeur.absences,
      statistiques: professeur.statistiques
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la récupération de l\'historique' });
  }
});
}

exports.get4357 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs/:id/historique', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id)
      .populate('retards.signalePar', 'nom')
      .populate('absences.signalePar', 'nom')
      .lean();

    if (!professeur) {
      return res.status(404).json({ message: 'Professeur introuvable' });
    }

    res.json({
      professeur: {
        nom: professeur.nom,
        email: professeur.email,
        matiere: professeur.matiere
      },
      retards: professeur.retards,
      absences: professeur.absences,
      statistiques: professeur.statistiques
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la récupération de l\'historique' });
  }
});
}

exports.post7874 = function({ app, authAdminOrInscripteurOrPaiementManager, upload, Professeur, bcrypt, Cours }){
app.post('/api/professeurs', authAdminOrInscripteurOrPaiementManager, upload.single('image'), async (req, res) => {
  try {
    const {
      nom,
      email,
      cin,
      motDePasse,
      cours,
      telephone,
      dateNaissance,
      actif,
      genre,
      matiere
    } = req.body;

    // 🔐 Vérification email unique
    const existe = await Professeur.findOne({ email });
    if (existe) return res.status(400).json({ message: '📧 Cet email est déjà utilisé' });

    // 🆔 Vérification CIN unique
    const existeCin = await Professeur.findOne({ cin });
    if (existeCin) return res.status(400).json({ message: '🆔 Ce CIN est déjà utilisé' });

    // ✅ Vérification genre
    if (!['Homme', 'Femme'].includes(genre)) {
      return res.status(400).json({ message: '🚫 Genre invalide. Doit être Homme ou Femme' });
    }

    // ✅ Matière obligatoire
    if (!matiere || matiere.trim() === '') {
      return res.status(400).json({ message: '🚫 La matière est requise' });
    }

    // ✅ CIN obligatoire
    if (!cin || cin.trim() === '') {
      return res.status(400).json({ message: '🚫 Le CIN est requis' });
    }

    // 🖼️ Image
    const imagePath = req.file ? `/uploads/${req.file.filename}` : '';

    // 📅 Date de naissance
    const date = dateNaissance ? new Date(dateNaissance) : null;

    // 🔐 Hash mot de passe
    const hashed = await bcrypt.hash(motDePasse, 10);

    // ✅ Convertir actif en booléen
    const actifBool = actif === 'true' || actif === true;

    // 📦 Créer le professeur
    const professeur = new Professeur({
      nom,
      email,
      cin,
      motDePasse: hashed,
      genre,
      telephone,
      dateNaissance: date,
      image: imagePath,
      actif: actifBool,
      cours,
      matiere
    });

    await professeur.save();

    // ✅ Utiliser le nom réellement sauvegardé (au cas où il a été formaté par mongoose)
    const nomProf = professeur.nom;

    // 🔁 Mettre à jour chaque Cours pour y inclure ce professeur
    if (Array.isArray(cours)) {
      for (const coursNom of cours) {
        const coursDoc = await Cours.findOne({ nom: coursNom });
        if (coursDoc && !coursDoc.professeur.includes(nomProf)) {
          coursDoc.professeur.push(nomProf);
          await coursDoc.save();
        }
      }
    }

    res.status(201).json({
      message: '✅ Professeur créé avec succès',
      professeur
    });

  } catch (err) {
    console.error('❌ Erreur lors de la création du professeur:', err);
    res.status(500).json({ message: '❌ Erreur serveur', error: err.message });
  }
});
}

exports.put7967 = function({ app, authAdminOrInscripteurOrPaiementManager, upload, Professeur, Cours, bcrypt }){
app.put('/api/professeurs/:id', authAdminOrInscripteurOrPaiementManager, upload.single('image'), async (req, res) => {
  try {
    const professeurId = req.params.id;
    const {
      nom,
      genre,
      cin,
      dateNaissance,
      telephone,
      email,
      motDePasse,
      actif,
      matiere
    } = req.body;

    let cours = req.body.cours;

    // 🧠 S'assurer que cours est un tableau
    if (!cours) cours = [];
    if (typeof cours === 'string') cours = [cours];

    // 🔍 Récupérer les anciens cours du professeur
    const ancienProf = await Professeur.findById(professeurId);
    if (!ancienProf) return res.status(404).json({ message: "Professeur introuvable" });

    // 🆔 Vérification CIN unique (sauf pour le professeur actuel)
    if (cin && cin !== ancienProf.cin) {
      const existeCin = await Professeur.findOne({ cin, _id: { $ne: professeurId } });
      if (existeCin) return res.status(400).json({ message: '🆔 Ce CIN est déjà utilisé par un autre professeur' });
    }

    // 📧 Vérification email unique (sauf pour le professeur actuel)
    if (email && email !== ancienProf.email) {
      const existeEmail = await Professeur.findOne({ email, _id: { $ne: professeurId } });
      if (existeEmail) return res.status(400).json({ message: '📧 Cet email est déjà utilisé par un autre professeur' });
    }

    const ancienCours = ancienProf.cours || [];

    // ➖ Cours supprimés
    const coursSupprimes = ancienCours.filter(c => !cours.includes(c));
    // ➕ Cours ajoutés
    const coursAjoutes = cours.filter(c => !ancienCours.includes(c));

    // 🧼 Retirer le prof des cours supprimés
    for (const coursNom of coursSupprimes) {
      await Cours.updateOne(
        { nom: coursNom },
        { $pull: { professeur: ancienProf.nom } }
      );
    }

    // 🧩 Ajouter le prof dans les cours ajoutés
    for (const coursNom of coursAjoutes) {
      await Cours.updateOne(
        { nom: coursNom },
        { $addToSet: { professeur: nom } }
      );
    }

    // 🛠️ Données à mettre à jour
    const updateData = {
      nom,
      genre,
      cin,
      dateNaissance: new Date(dateNaissance),
      telephone,
      email,
      cours,
      matiere,
      actif: actif === 'true' || actif === true
    };

    // 📷 Gestion de l'image
    if (req.file) {
      updateData.image = `/uploads/${req.file.filename}`;
    }

    // 🔐 Mot de passe s'il est modifié
    if (motDePasse && motDePasse.trim() !== '') {
      updateData.motDePasse = await bcrypt.hash(motDePasse, 10);
    }

    // ✅ Mise à jour du professeur
    const updatedProf = await Professeur.findByIdAndUpdate(
      professeurId,
      updateData,
      { new: true, runValidators: true }
    ).select('');

    res.json({ message: "✅ Professeur modifié avec succès", professeur: updatedProf });

  } catch (err) {
    console.error('❌ Erreur lors de la modification:', err);
    res.status(500).json({ message: "Erreur lors de la modification", error: err.message });
  }
});
}

exports.post8537 = function({ app, Professeur, jwt }){
app.post('/api/professeurs/login', async (req, res) => {
  try {
    const { email, motDePasse } = req.body;
    const professeur = await Professeur.findOne({ email });
    if (!professeur) return res.status(404).json({ message: 'Professeur non trouvé' });

    const isValid = await professeur.comparePassword(motDePasse);
    if (!isValid) return res.status(401).json({ message: 'Mot de passe incorrect' });

    const token = jwt.sign({ id: professeur._id, role: 'prof' }, 'jwt_secret_key', { expiresIn: '7d' });

    res.json({ professeur, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.patch8558 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.patch('/api/professeurs/:id/actif',authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const prof = await Professeur.findById(req.params.id);
    if (!prof) return res.status(404).json({ message: 'Professeur introuvable' });

    prof.actif = !prof.actif;
    await prof.save();

    res.json(prof); // ✅ نرجع بيانات الأستاذ المحدثة
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.delete9404 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.delete('/api/professeurs/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    await Professeur.findByIdAndDelete(req.params.id);
    res.json({ message: 'Professeur supprimé avec succès' });
  } catch (err) {
    console.error('❌ Erreur suppression:', err);
    res.status(500).json({ message: 'Erreur lors de la suppression', error: err.message });
  }
});
}

exports.get9572 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs/tous', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeurs = await Professeur.find({ actif: true })
      .select('nom matiere cours email')
      .sort({ nom: 1 });
    res.json(professeurs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get9892 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeurs = await Professeur.find()
      .select('-motDePasse')
      .populate('creeParAdmin', 'nom email')
      .populate('creeParInscripteur', 'nom email')
      .sort({ createdAt: -1 });
    
    res.json(professeurs);
  } catch (err) {
    console.error('Erreur lors de l\'affichage des professeurs:', err);
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get9908 = function({ app, authAdminOrInscripteurOrPaiementManager, Professeur }){
app.get('/api/professeurs/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.params.id)
      .select('-motDePasse')
      .populate('creeParAdmin', 'nom email')
      .populate('creeParInscripteur', 'nom email');
    
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }
    
    res.json(professeur);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}
