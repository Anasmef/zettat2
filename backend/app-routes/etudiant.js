
exports.get1154 = function({ app, authEtudiant, Etudiant, Paiement }){
app.get('/api/etudiant/notifications', authEtudiant, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.etudiantId);
    const aujourdHui = new Date();

    const paiements = await Paiement.find({ etudiant: req.etudiantId });

    // Grouper les paiements par cours
    const paiementsParCours = new Map();

    for (const p of paiements) {
      for (const nomCours of p.cours) {
        if (!paiementsParCours.has(nomCours)) {
          paiementsParCours.set(nomCours, []);
        }
        paiementsParCours.get(nomCours).push(p);
      }
    }

    const notifications = [];

    for (const [cours, paiementsCours] of paiementsParCours.entries()) {
      // Construire les périodes {debut, fin} pour chaque paiement
      const periodes = paiementsCours.map(p => {
        const debut = new Date(p.moisDebut);
        const fin = new Date(debut);
        fin.setMonth(fin.getMonth() + p.nombreMois);
        return { debut, fin };
      });

      // Trier les périodes par date de début
      periodes.sort((a, b) => a.debut - b.debut);

      // Fusionner les périodes qui se chevauchent ou se suivent
      const fusionnees = [];
      let current = periodes[0];

      for (let i = 1; i < periodes.length; i++) {
        const next = periodes[i];
        if (next.debut <= current.fin) {
          // Chevauchement ou continuité
          current.fin = new Date(Math.max(current.fin.getTime(), next.fin.getTime()));
        } else {
          fusionnees.push(current);
          current = next;
        }
      }
      fusionnees.push(current);

      // Vérifier si aujourd'hui est dans une des périodes fusionnées
      let estActif = false;
      let joursRestants = null;

      for (const periode of fusionnees) {
        if (aujourdHui >= periode.debut && aujourdHui <= periode.fin) {
          estActif = true;
          joursRestants = Math.ceil((periode.fin - aujourdHui) / (1000 * 60 * 60 * 24));
          break;
        }
      }

      if (!estActif) {
        const derniereFin = fusionnees[fusionnees.length - 1].fin;
        const joursDepuis = Math.ceil((aujourdHui - derniereFin) / (1000 * 60 * 60 * 24));
        notifications.push({
          type: 'paiement_expire',
          cours,
          message: `💰 Le paiement pour le cours "${cours}" a expiré depuis ${joursDepuis} jour(s).`
        });
      } else if (joursRestants <= 2) {
        notifications.push({
          type: 'paiement_bientot',
          cours,
          message: `⏳ Le paiement pour le cours "${cours}" expirera dans ${joursRestants} jour(s).`
        });
      }
    }

    res.json(notifications);
  } catch (err) {
    console.error('Erreur lors du chargement des notifications paiement étudiant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6903 = function({ app, authEtudiant, Etudiant, Professeur }){
app.get('/api/etudiant/mes-cours', authEtudiant, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.etudiantId);
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    const coursAvecProfs = await Promise.all(
      etudiant.cours.map(async (nomCours) => {
        const professeurs = await Professeur.find({ cours: nomCours })
          .select('_id nom matiere');
        return { nomCours, professeurs };
      })
    );

    res.status(200).json(coursAvecProfs);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.post6924 = function({ app, authEtudiant, exerciceUpload, Professeur, Exercice }){
app.post(
  '/api/etudiant/exercices',
  authEtudiant,
  exerciceUpload.single('fichier'),
  async (req, res) => {
    try {
      const { titre, cours, type, numero, professeurId } = req.body;

      // ✅ التحقق من الحقول المطلوبة
      if (!titre || !cours || !type || !numero || !professeurId || !req.file) {
        return res.status(400).json({ message: 'Tous les champs sont requis.' });
      }

      // ✅ التأكد أن الأستاذ يدرّس هذا الكورس
      const professeur = await Professeur.findById(professeurId);
      if (!professeur || !professeur.cours.includes(cours)) {
        return res.status(400).json({
          message: '❌ Le professeur sélectionné n\'enseigne pas ce cours.'
        });
      }

      // ✅ إنشاء التمرين
      const fichier = `/uploads/${req.file.filename}`;
      const exercice = new Exercice({
        titre,
        cours,
        type,
        numero,
        fichier,
        etudiant: req.etudiantId,
        professeur: professeurId
      });

      await exercice.save();
      res.status(201).json({
        message: '✅ Exercice envoyé avec succès',
        exercice
      });
    } catch (err) {
      console.error('❌ Erreur envoi exercice:', err);
      res.status(500).json({
        message: '❌ Erreur lors de l\'envoi du devoir',
        error: err.message
      });
    }
  }
);
}

exports.delete6974 = function({ app, authEtudiant, Exercice, require }){
app.delete('/api/etudiant/exercices/:id', authEtudiant, async (req, res) => {
  try {
    const exercice = await Exercice.findOne({ _id: req.params.id, etudiant: req.etudiantId });

    if (!exercice) {
      return res.status(404).json({ message: 'Exercice introuvable' });
    }

    const maintenant = new Date();
    const diffHeures = (maintenant - exercice.dateEnvoi) / (1000 * 60 * 60);

    if (diffHeures > 24) {
      return res.status(403).json({ message: '⛔ Impossible de supprimer après 24h' });
    }

    // Optionnel : supprimer fichier physique
    const fs = require('fs');
    if (fs.existsSync(`.${exercice.fichier}`)) {
      fs.unlinkSync(`.${exercice.fichier}`);
    }

    await exercice.deleteOne();
    res.json({ message: '✅ Exercice supprimé avec succès' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur suppression', error: err.message });
  }
});
}

exports.get7127 = function({ app, authEtudiant, Exercice }){
app.get('/api/etudiant/mes-exercices', authEtudiant, async (req, res) => {
  try {
    const exercices = await Exercice.find({ etudiant: req.etudiantId })
      .populate('professeur', 'nom matiere') // ✅ إظهار اسم ومادة الأستاذ
      .sort({ dateUpload: -1 });

    res.json(exercices);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});
}

exports.get8571 = function({ app, authEtudiant, Etudiant }){
app.get('/api/etudiant/profile', authEtudiant, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.etudiantId).select('-motDePasse'); // ✅ هنا التعديل
    if (!etudiant) return res.status(404).json({ message: 'Étudiant introuvable' });
    res.json(etudiant);
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب الملف الشخصي', error: err.message });
  }
});
}

exports.get8949 = function({ app, authEtudiant, Presence }){
app.get('/api/etudiant/presences', authEtudiant, async (req, res) => {
  try {
    const presences = await Presence.find({ 
      etudiant: req.etudiantId, 
      present: true,
      retardMinutes: 0  // Présent ET sans retard
    });
    res.json(presences);
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب بيانات الحضور', error: err.message });
  }
});
}

exports.get8963 = function({ app, authEtudiant, Presence }){
app.get('/api/etudiant/absences', authEtudiant, async (req, res) => {
  try {
    const absences = await Presence.find({ 
      etudiant: req.etudiantId, 
      present: false  // Absent
    });
    res.json(absences);
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب بيانات الغيابات', error: err.message });
  }
});
}

exports.get8976 = function({ app, authEtudiant, Presence }){
app.get('/api/etudiant/retards', authEtudiant, async (req, res) => {
  try {
    const retards = await Presence.find({ 
      etudiant: req.etudiantId, 
      present: true,           // Présent
      retardMinutes: { $gt: 0 } // MAIS avec retard > 0 minutes
    });
    res.json(retards);
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب بيانات التأخير', error: err.message });
  }
});
}

exports.get8990 = function({ app, authEtudiant, Presence }){
app.get('/api/etudiant/presences/stats', authEtudiant, async (req, res) => {
  try {
    const presences = await Presence.find({ etudiant: req.etudiantId })
      .sort({ dateSession: -1 });
    
    // 📊 Calcul des statistiques
    const stats = {
      total: presences.length,
      presents: presences.filter(p => p.present && p.retardMinutes === 0).length,
      absents: presences.filter(p => !p.present).length,
      retards: presences.filter(p => p.present && p.retardMinutes > 0).length,
      totalRetardMinutes: presences
        .filter(p => p.retardMinutes > 0)
        .reduce((sum, p) => sum + p.retardMinutes, 0)
    };

    // 📈 Calcul du pourcentage
    if (stats.total > 0) {
      stats.pourcentagePresence = Math.round(
        ((stats.presents + stats.retards) / stats.total) * 100
      );
      stats.pourcentageRetard = Math.round(
        (stats.retards / stats.total) * 100
      );
    }

    res.json({
      presences,
      stats
    });
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب الإحصائيات', error: err.message });
  }
});
}

exports.get9393 = function({ app, authEtudiant, Paiement }){
app.get('/api/etudiant/paiements', authEtudiant, async (req, res) => {
  try {
    const paiements = await Paiement.find({ etudiant: req.etudiantId });
    res.json(paiements);
  } catch (err) {
    res.status(500).json({ message: 'خطأ في جلب بيانات الدفعات', error: err.message });
  }
});
}

exports.get9423 = function({ app, Etudiant }){
app.get('/etudiant/:id', async (req, res) => {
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

exports.put10233 = function({ app, authEtudiant, Etudiant, bcrypt }){
app.put('/api/etudiant/profil', authEtudiant, async (req, res) => {
  try {
    const { email, motDePasse, motDePasseActuel } = req.body;

    // Récupérer l'étudiant actuel
    const etudiant = await Etudiant.findById(req.etudiantId);
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // Vérification du mot de passe actuel (obligatoire pour toute modification)
    if (!motDePasseActuel || motDePasseActuel.trim() === '') {
      return res.status(400).json({ message: 'Mot de passe actuel requis' });
    }

    const motDePasseValide = await bcrypt.compare(motDePasseActuel, etudiant.motDePasse);
    if (!motDePasseValide) {
      return res.status(400).json({ message: 'Mot de passe actuel incorrect' });
    }

    const modifications = {};

    // Mise à jour de l'email
    if (email && email.trim() !== '') {
      const emailTrimmed = email.toLowerCase().trim();
      
      // Validation du format email
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailTrimmed)) {
        return res.status(400).json({ message: 'Format d\'email invalide' });
      }

      // Vérifier que l'email n'est pas déjà utilisé par un autre étudiant
      const emailExiste = await Etudiant.findOne({ 
        email: emailTrimmed, 
        _id: { $ne: req.etudiantId } 
      });
      
      if (emailExiste) {
        return res.status(400).json({ message: 'Cet email est déjà utilisé' });
      }

      modifications.email = emailTrimmed;
    }

    // Mise à jour du mot de passe
    if (motDePasse && motDePasse.trim() !== '') {
      if (motDePasse.length < 6) {
        return res.status(400).json({ message: 'Le nouveau mot de passe doit contenir au moins 6 caractères' });
      }

      const hashedPassword = await bcrypt.hash(motDePasse.trim(), 10);
      modifications.motDePasse = hashedPassword;
    }

    // Vérifier qu'au moins une modification est demandée
    if (Object.keys(modifications).length === 0) {
      return res.status(400).json({ message: 'Aucune modification à effectuer' });
    }

    // Appliquer les modifications
    modifications.updatedAt = new Date();

    const etudiantMiseAJour = await Etudiant.findByIdAndUpdate(
      req.etudiantId,
      modifications,
      { new: true, runValidators: true }
    );

    // Retourner la réponse sans le mot de passe
    const response = {
      _id: etudiantMiseAJour._id,
      email: etudiantMiseAJour.email,
      prenom: etudiantMiseAJour.prenom,
      nomDeFamille: etudiantMiseAJour.nomDeFamille,
      updatedAt: etudiantMiseAJour.updatedAt
    };

    res.status(200).json({
      message: 'Profil mis à jour avec succès',
      etudiant: response
    });

  } catch (err) {
    console.error('Erreur mise à jour profil étudiant:', err);
    
    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: 'Erreur de validation', errors });
    }

    if (err.code === 11000) {
      return res.status(400).json({ message: 'Email déjà utilisé' });
    }

    res.status(500).json({
      message: 'Erreur interne du serveur',
      error: err.message
    });
  }
});
}

exports.get10490 = function({ app, authEtudiant, Etudiant }){
app.get('/api/etudiant/me', authEtudiant, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.etudiantId).select('-motDePasse');
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }
    res.json(etudiant);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get10500 = function({ app, authEtudiant, Etudiant, Professeur, Message }){
app.get('/api/etudiant/mes-professeurs-messages', authEtudiant, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.etudiantId);
    const coursEtudiant = etudiant.cours;

    const professeurs = await Professeur.find({
      cours: { $in: coursEtudiant },
      actif: true
    }).select('_id nom cours image genre lastSeen');

    // Pour chaque professeur, obtenir le dernier message
    const professeursAvecMessages = await Promise.all(
      professeurs.map(async (prof) => {
        const dernierMessage = await Message.findOne({
          $or: [
            { expediteur: prof._id, destinataire: req.etudiantId },
            { expediteur: req.etudiantId, destinataire: prof._id }
          ]
        })
        .sort({ date: -1 })
        .select('contenu date roleExpediteur');

        return {
          ...prof.toObject(),
          dernierMessage
        };
      })
    );

    res.json(professeursAvecMessages);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get12840 = function({ app, authEtudiant, Etudiant, Professeur }){
app.get('/api/etudiant/mes-professeurs', authEtudiant, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.etudiantId);
    const coursEtudiant = etudiant.cours;

    const professeurs = await Professeur.find({
      cours: { $in: coursEtudiant },
      actif: true
    }).select('_id nom cours image genre');

    res.json(professeurs);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get13826 = function({ app, authEtudiant, Etudiant }){
app.get('/api/etudiant/photo/info', authEtudiant, async (req, res) => {
  try {
    const etudiantId = req.etudiantId; // Vient de votre middleware authEtudiant
    
    const etudiant = await Etudiant.findById(etudiantId).select(
      'nomComplet email image codeMassar niveau'
    );
    
    if (!etudiant) {
      return res.status(404).json({
        success: false,
        message: {
          ar: 'الطالب غير موجود',
          fr: 'Étudiant non trouvé'
        }
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        nomComplet: etudiant.nomComplet,
        email: etudiant.email,
        image: etudiant.image,
        codeMassar: etudiant.codeMassar,
        niveau: etudiant.niveau,
        photoDejaEnvoyee: !!etudiant.image
      }
    });
  } catch (error) {
    console.error('Erreur récupération infos étudiant:', error);
    res.status(500).json({
      success: false,
      message: {
        ar: 'حدث خطأ في الخادم',
        fr: 'Erreur serveur'
      }
    });
  }
});
}

exports.post14154 = function({ app, authEtudiant, uploadPhotoEtudiant, Etudiant, fs }){
app.post('/api/etudiant/photo/upload-photo', authEtudiant, uploadPhotoEtudiant.single('photo'), async (req, res) => {
  try {
    const etudiantId = req.etudiantId;
    
    // Vérifier si l'étudiant existe
    const etudiant = await Etudiant.findById(etudiantId);
    
    if (!etudiant) {
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(404).json({
        success: false,
        message: {
          ar: 'الطالب غير موجود',
          fr: 'Étudiant non trouvé'
        }
      });
    }
    
    // ✅ VÉRIFIER SI PHOTO DÉJÀ ENVOYÉE (BLOQUAGE)
    if (etudiant.image) {
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(403).json({
        success: false,
        photoDejaEnvoyee: true,
        message: {
          ar: 'لقد قمت بإرسال صورتك بالفعل. إذا كنت بحاجة إلى تعديلها، يرجى التواصل مع الإدارة المدرسية',
          fr: 'Vous avez déjà envoyé votre photo. Si vous devez la modifier, veuillez contacter la scolarité'
        }
      });
    }
    
    // Vérifier si un fichier a été uploadé
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: {
          ar: 'الرجاء اختيار صورة',
          fr: 'Veuillez sélectionner une photo'
        }
      });
    }
    
    // ✅ SAUVEGARDER LE CHEMIN DE LA PHOTO
    etudiant.image = req.file.path;
    await etudiant.save();
    
    res.status(200).json({
      success: true,
      message: {
        ar: 'تم إرسال الصورة بنجاح!',
        fr: 'Photo envoyée avec succès !'
      },
      data: {
        imagePath: etudiant.image
      }
    });
  } catch (error) {
    console.error('Erreur upload photo:', error);
    
    // Supprimer le fichier en cas d'erreur
    if (req.file) {
      fs.unlinkSync(req.file.path);
    }
    
    // Gestion erreur taille fichier
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: {
          ar: 'حجم الملف كبير جداً. الحد الأقصى هو 3 ميغابايت',
          fr: 'Fichier trop volumineux. Taille maximale : 3MB'
        }
      });
    }
    
    res.status(500).json({
      success: false,
      message: {
        ar: 'حدث خطأ أثناء رفع الصورة',
        fr: 'Erreur lors de l\'envoi de la photo'
      }
    });
  }
});
}
