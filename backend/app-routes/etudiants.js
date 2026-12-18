
exports.get1268 = function({ app, authProfesseur, Etudiant }){
app.get('/api/etudiants/niveaux-uniques', authProfesseur, async (req, res) => {
  try {
    const niveaux = await Etudiant.distinct('niveau', { actif: true, hidden: { $ne: true } });
    res.json(niveaux.sort());
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get1278 = function({ app, authProfesseur, Etudiant }){
app.get('/api/etudiants/par-niveau/:niveau', authProfesseur, async (req, res) => {
  try {
    const { niveau } = req.params;
    const etudiants = await Etudiant.find({
      niveau: niveau,
      actif: true,
      hidden: { $ne: true }
    }).select('nomComplet codeMassar cin dateNaissance niveau').sort({ nomComplet: 1 });

    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get1737 = function({ app, authProfesseur, STUDENTS_BY_LEVEL, Etudiant }){
app.get('/api/etudiants/niveau-structure/:niveau', authProfesseur, async (req, res) => {
  try {
    const { niveau } = req.params;
    
    // Récupérer les codes massar pour ce niveau
    const codesFromFile = STUDENTS_BY_LEVEL[niveau] || [];
    
    if (codesFromFile.length === 0) {
      return res.json([]);
    }

    // Récupérer les étudiants de la base de données par code massar
    const etudiants = await Etudiant.find({
      codeMassar: { $in: codesFromFile },
      actif: true,
      hidden: { $ne: true }
    }).select('nomComplet codeMassar cin dateNaissance niveau').sort({ nomComplet: 1 });

    // Trier dans le même ordre que la liste des codes
    const sortedEtudiants = codesFromFile
      .map(code => etudiants.find(e => e.codeMassar === code))
      .filter(Boolean);

    res.json(sortedEtudiants);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get1839 = function({ app, Etudiant }){
app.get('/api/etudiants/public/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validation de l'ID
    if (!id || !id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'ID étudiant invalide' });
    }
    
    // Récupérer l'étudiant
    const etudiant = await Etudiant.findById(id).select(
      'nomComplet genre email dateNaissance lieuNaissance nationalite ' +
      'niveau codeMassar telephoneEtudiant adresse transport cours ' +
      'image autorise paye nomCompletPere nomCompletMere telephonePere ' +
      'telephoneMere travailPere travailMere prixTotal pourcentageBourse ' +
      'anneeScolaire actif'
    );
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }
    
    res.json(etudiant);
    
  } catch (error) {
    console.error('Erreur:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.post1939 = function({ app, authAdminOrInscripteurOrPaiementManager, upload, checkFieldPermissions, Etudiant, bcrypt }){
app.post('/api/etudiants', authAdminOrInscripteurOrPaiementManager, upload.single('image'), checkFieldPermissions, async (req, res) => {
  console.log('🔍 === DÉBUT ROUTE POST ===');
  console.log('🔍 req.body reçu:', req.body);
  console.log('🔍 req.file:', req.file);
  
  try {
    const {
      nomComplet, genre, dateNaissance, lieuNaissance, nationalite,
      nomCompletPere, nomCompletMere, travailPere, travailMere,
      telephoneEtudiant, telephonePere, telephoneMere,
      codeMassar, cin, adresse, email, motDePasse, niveau, transport,
      prixTotal, paye, pourcentageBourse, typePaiement, anneeScolaire
    } = req.body;

    let { cours, actif } = req.body;

    console.log('🔍 Variables extraites:');
    console.log('🔍 nomComplet:', nomComplet);
    console.log('🔍 cin:', cin);
    console.log('🔍 transport:', transport, typeof transport);
    console.log('🔍 actif:', actif, typeof actif);

    // ===== VALIDATION DU SEUL CHAMP OBLIGATOIRE =====
    if (!nomComplet || nomComplet.toString().trim() === '') {
      console.log('❌ Nom complet manquant');
      return res.status(400).json({
        message: 'Le nom complet est obligatoire'
      });
    }

    console.log('✅ Validation champ obligatoire passée');

    // ===== VALIDATION DES FORMATS (SEULEMENT SI LES CHAMPS SONT FOURNIS) =====
    
    // CIN - validation seulement si fourni
    if (cin && cin.trim()) {
      const cinRegex = /^[A-Z]{1,2}\d{6,8}$/i;
      if (!cinRegex.test(cin.trim().toUpperCase())) {
        console.log('❌ CIN invalide:', cin);
        return res.status(400).json({ 
          message: 'Format de CIN invalide (ex: AB123456)' 
        });
      }
    }

    // Email - validation seulement si fourni
    if (email && email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        console.log('❌ Email invalide:', email);
        return res.status(400).json({ message: 'Format d\'email invalide' });
      }
    }

    // Mot de passe - validation seulement si fourni
    if (motDePasse && motDePasse.trim() && motDePasse.length < 6) {
      console.log('❌ Mot de passe trop court:', motDePasse.length);
      return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    // Année scolaire - validation seulement si fournie
    if (anneeScolaire && anneeScolaire.trim()) {
      const anneeScolaireRegex = /^\d{4}\/\d{4}$/;
      if (!anneeScolaireRegex.test(anneeScolaire.trim())) {
        console.log('❌ Année scolaire invalide:', anneeScolaire);
        return res.status(400).json({ message: 'L\'année scolaire doit être au format YYYY/YYYY (ex: 2025/2026)' });
      }
    }

    // Genre - validation seulement si fourni
    if (genre && !['Homme', 'Femme'].includes(genre)) {
      console.log('❌ Genre invalide:', genre);
      return res.status(400).json({ message: 'Le genre doit être "Homme" ou "Femme"' });
    }

    // Téléphones - validation seulement si fournis
    const phoneRegex = /^[0-9+\-\s]{8,15}$/;
    if (telephoneEtudiant && telephoneEtudiant.trim() && !phoneRegex.test(telephoneEtudiant.trim())) {
      console.log('❌ Téléphone étudiant invalide:', telephoneEtudiant);
      return res.status(400).json({ message: 'Format de téléphone étudiant invalide' });
    }
    
    if (telephonePere && telephonePere.trim() && !phoneRegex.test(telephonePere.trim())) {
      console.log('❌ Téléphone père invalide:', telephonePere);
      return res.status(400).json({ message: 'Format de téléphone père invalide' });
    }
    if (telephoneMere && telephoneMere.trim() && !phoneRegex.test(telephoneMere.trim())) {
      console.log('❌ Téléphone mère invalide:', telephoneMere);
      return res.status(400).json({ message: 'Format de téléphone mère invalide' });
    }

    // Nationalité - validation seulement si fournie
    if (nationalite && nationalite.trim() && nationalite.trim().length < 2) {
      console.log('❌ Nationalité invalide:', nationalite);
      return res.status(400).json({ message: 'Nationalité invalide' });
    }

    console.log('✅ Validation formats passée');

    // ===== VÉRIFICATION D'UNICITÉ (SEULEMENT SI LES CHAMPS SONT FOURNIS) =====
    const verifications = [];
    
    if (email && email.trim()) {
      verifications.push(Etudiant.findOne({ email: email.toLowerCase().trim() }));
    } else {
      verifications.push(Promise.resolve(null));
    }
    
    if (codeMassar && codeMassar.trim()) {
      verifications.push(Etudiant.findOne({ codeMassar: codeMassar.trim() }));
    } else {
      verifications.push(Promise.resolve(null));
    }

    if (cin && cin.trim()) {
      verifications.push(Etudiant.findOne({ cin: cin.trim().toUpperCase() }));
    } else {
      verifications.push(Promise.resolve(null));
    }

    const [emailExistant, massarExistant, cinExistant] = await Promise.all(verifications);
    
    if (emailExistant) {
      console.log('❌ Email déjà utilisé:', email);
      return res.status(400).json({ message: 'Email déjà utilisé par un autre étudiant' });
    }
    if (massarExistant) {
      console.log('❌ Code Massar déjà utilisé:', codeMassar);
      return res.status(400).json({ message: 'Code Massar déjà utilisé par un autre étudiant' });
    }
    if (cinExistant) {
      console.log('❌ CIN déjà utilisé:', cin);
      return res.status(400).json({ message: 'CIN déjà utilisé par un autre étudiant' });
    }

    console.log('✅ Vérification unicité passée');

    // ===== TRAITEMENT / CONVERSIONS =====
    const toBool = (v) => {
      console.log(`🔍 toBool appelé avec:`, v, typeof v);
      if (typeof v === 'string') {
        const lowerV = v.toLowerCase().trim();
        if (lowerV === 'true') return true;
        if (lowerV === 'false') return false;
        return Boolean(v);
      }
      if (typeof v === 'boolean') return v;
      return Boolean(v);
    };

    const toNumber = (v) => {
      if (v === undefined || v === null || v === '') return 0;
      const n = parseFloat(v);
      return isNaN(n) ? 0 : n;
    };

    const toDate = (d) => {
      if (!d) return null;
      const date = new Date(d);
      return isNaN(date.getTime()) ? null : date;
    };

    // Conversions numériques
    const prixTotalNum = toNumber(prixTotal);
    const pourcentageBourseNum = toNumber(pourcentageBourse);
    
    if (prixTotalNum < 0) {
      console.log('❌ Prix total négatif:', prixTotalNum);
      return res.status(400).json({ message: 'Le prix total ne peut pas être négatif' });
    }
    if (pourcentageBourseNum < 0 || pourcentageBourseNum > 100) {
      console.log('❌ Pourcentage bourse invalide:', pourcentageBourseNum);
      return res.status(400).json({ message: 'Le pourcentage de bourse doit être entre 0 et 100' });
    }

    // Type paiement
    const typesValides = ['Cash', 'Virement', 'Chèque', 'En ligne'];
    const typePaySelected = typePaiement || 'Cash';
    if (!typesValides.includes(typePaySelected)) {
      console.log('❌ Type paiement invalide:', typePaySelected);
      return res.status(400).json({
        message: `Type de paiement invalide. Types valides: ${typesValides.join(', ')}`
      });
    }

    // Date de naissance - validation seulement si fournie
    let dateNaissanceFormatted = null;
    let age = null;
    
    if (dateNaissance) {
      dateNaissanceFormatted = toDate(dateNaissance);
      if (!dateNaissanceFormatted) {
        console.log('❌ Date de naissance invalide:', dateNaissance);
        return res.status(400).json({ message: 'Format de date de naissance invalide' });
      }

      // Âge
      const aujourdHui = new Date();
      age = aujourdHui.getFullYear() - dateNaissanceFormatted.getFullYear();
      const m = aujourdHui.getMonth() - dateNaissanceFormatted.getMonth();
      if (m < 0 || (m === 0 && aujourdHui.getDate() < dateNaissanceFormatted.getDate())) age--;
      
      if (age < 10 || age > 25) {
        console.log('❌ Âge invalide:', age);
        return res.status(400).json({ message: 'L\'âge de l\'étudiant doit être entre 10 et 25 ans' });
      }
    }

    console.log('✅ Toutes validations passées, âge:', age);

    // Cours
    if (typeof cours === 'string') {
      cours = cours.split(',').map(c => c.trim()).filter(Boolean);
    } else if (!Array.isArray(cours)) {
      cours = [];
    }

    // Conversions booléennes
    const transportBool = transport !== undefined ? toBool(transport) : false;
    const actifBool = actif !== undefined ? toBool(actif) : true;
    const payeBool = toBool(paye);

    console.log('🔍 === CONVERSIONS FINALES ===');
    console.log('🔍 transportBool:', transportBool);
    console.log('🔍 actifBool:', actifBool);
    console.log('🔍 payeBool:', payeBool);

    // Image
    const imagePath = req.file ? `/uploads/${req.file.filename}` : '';

    // Hash MDP seulement si fourni
    let hashedPassword = '';
    if (motDePasse && motDePasse.trim()) {
      console.log('🔍 Hachage du mot de passe...');
      hashedPassword = await bcrypt.hash(motDePasse.trim(), 12);
    }

    // ===== CRÉATION DE L'ÉTUDIANT =====
    const etudiantData = {
      nomComplet: nomComplet.trim(),
      genre: genre || '',
      dateNaissance: dateNaissanceFormatted,
      lieuNaissance: (lieuNaissance || '').trim(),
      nationalite: (nationalite || '').trim(),
      cin: cin ? cin.trim().toUpperCase() : undefined,
      nomCompletPere: (nomCompletPere || '').trim(),
      nomCompletMere: (nomCompletMere || '').trim(),
      travailPere: (travailPere || '').trim(),
      travailMere: (travailMere || '').trim(),
      telephoneEtudiant: (telephoneEtudiant || '').trim(),
      telephonePere: (telephonePere || '').trim(),
      telephoneMere: (telephoneMere || '').trim(),
      codeMassar: (codeMassar || '').trim(),
      adresse: (adresse || '').trim(),
      email: email ? email.toLowerCase().trim() : '',
      motDePasse: hashedPassword,
      niveau: (niveau || '').trim(),
      transport: transportBool,
      cours,
      image: imagePath,
      actif: actifBool,
      creeParAdmin: req.adminId,
      creeParInscripteur: req.inscripteurId,
      prixTotal: prixTotalNum,
  mensualite: Number(req.body.mensualite || 0),
      paye: payeBool,
      pourcentageBourse: pourcentageBourseNum,
      typePaiement: typePaySelected,
      anneeScolaire: (anneeScolaire || '').trim()
    };

    console.log('🔍 === DONNÉES AVANT SAUVEGARDE ===');
    console.log('🔍 etudiantData.cin:', etudiantData.cin);
    console.log('🔍 etudiantData.transport:', etudiantData.transport);
    console.log('🔍 etudiantData.actif:', etudiantData.actif);
    console.log('🔍 etudiantData.paye:', etudiantData.paye);

    console.log('🔍 Création de l\'instance Etudiant...');
    const etudiant = new Etudiant(etudiantData);
    
    console.log('🔍 Sauvegarde en cours...');
    const etudiantSauve = await etudiant.save();

    console.log('✅ Étudiant sauvegardé avec succès!');
    console.log('🔍 etudiantSauve.cin:', etudiantSauve.cin);
    console.log('🔍 etudiantSauve.transport:', etudiantSauve.transport);

    // Réponse (sans mot de passe)
    const etudiantResponse = etudiantSauve.toObject();
    delete etudiantResponse.motDePasse;

    const montantBourse = (prixTotalNum * pourcentageBourseNum) / 100;
    const montantAPayer = prixTotalNum - montantBourse;

    res.status(201).json({
      message: 'Étudiant créé avec succès',
      etudiant: etudiantResponse,
      infosPaiement: {
        montantTotal: prixTotalNum,
        montantBourse: montantBourse,
        montantAPayer: montantAPayer,
        pourcentageBourse: pourcentageBourseNum,
        typePaiement: typePaySelected,
        statutPaiement: payeBool ? 'Payé' : (prixTotalNum === 0 ? 'Gratuit' : 'En attente')
      },
      metadata: {
        anneeScolaire: anneeScolaire ? anneeScolaire.trim() : '',
        niveau: niveau ? niveau.trim() : '',
        transport: transportBool,
        nombreCours: cours.length,
        dateCreation: etudiantSauve.createdAt
      }
    });

  } catch (err) {
    console.error('❌ === ERREUR DANS ROUTE POST ===');
    console.error('❌ Type d\'erreur:', err.name);
    console.error('❌ Message:', err.message);
    console.error('❌ Stack:', err.stack);

    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      console.error('❌ Erreurs de validation:', errors);
      return res.status(400).json({ message: 'Erreur de validation', errors });
    }

    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      const fieldNames = { 
        email: 'Email', 
        codeMassar: 'Code Massar',
        cin: 'CIN'
      };
      console.error('❌ Doublon détecté:', field);
      return res.status(400).json({
        message: `${fieldNames[field] || field} déjà utilisé par un autre étudiant`
      });
    }

    if (err.name === 'CastError') {
      console.error('❌ Erreur de cast:', err.path);
      return res.status(400).json({ message: `Format invalide pour le champ ${err.path}` });
    }

    res.status(500).json({
      message: 'Erreur interne du serveur',
      error: process.env.NODE_ENV === 'development' ? err.message : 'Une erreur est survenue'
    });
  }
});
}

exports.put2289 = function({ app, authAdminOrInscripteurOrPaiementManager, upload, checkFieldPermissions, Etudiant, bcrypt }){
app.put('/api/etudiants/:id', authAdminOrInscripteurOrPaiementManager, upload.single('image'), checkFieldPermissions, async (req, res) => {
  try {
    const {
      // Identité
      nomComplet,
      genre,
      dateNaissance,
      lieuNaissance,
      nationalite,
      cin,

      // Parents
      nomCompletPere,
      nomCompletMere,
      travailPere,
      travailMere,

      // Contact
      telephoneEtudiant,
      telephonePere,
      telephoneMere,

      // Scolarité
      codeMassar,
      adresse,
      email,
      motDePasse,
      niveau,
      transport,

      // Paiements
      prixTotal,
      paye,
      pourcentageBourse,
      typePaiement,
      anneeScolaire
    } = req.body;

    let { cours, actif } = req.body;

    // ===== VALIDATION DU CHAMP OBLIGATOIRE =====
    if (!nomComplet || nomComplet.toString().trim() === '') {
      return res.status(400).json({
        message: 'Le nom complet est obligatoire'
      });
    }

    // Trouver l'étudiant existant
    const etudiantExistant = await Etudiant.findById(req.params.id);
    if (!etudiantExistant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // ===== VALIDATION DES FORMATS (SEULEMENT SI LES CHAMPS SONT FOURNIS) =====
    
    // CIN (validation seulement si fourni)
    if (cin && cin.trim() !== '') {
      const cinRegex = /^[A-Z]{1,2}\d{6,8}$/i;
      if (!cinRegex.test(cin.trim().toUpperCase())) {
        return res.status(400).json({ 
          message: 'Format de CIN invalide (ex: AB123456)' 
        });
      }
    }

    // Email (validation seulement si fourni)
    if (email && email.trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return res.status(400).json({ message: 'Format d\'email invalide' });
      }
    }

    // Mot de passe (seulement si fourni)
    if (motDePasse && motDePasse.trim() !== '' && motDePasse.length < 6) {
      return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    // Année scolaire (validation seulement si fournie)
    if (anneeScolaire && anneeScolaire.trim() !== '') {
      const anneeScolaireRegex = /^\d{4}\/\d{4}$/;
      if (!anneeScolaireRegex.test(anneeScolaire.trim())) {
        return res.status(400).json({ message: 'L\'année scolaire doit être au format YYYY/YYYY (ex: 2025/2026)' });
      }
    }

    // Genre (validation seulement si fourni)
    if (genre && !['Homme', 'Femme'].includes(genre)) {
      return res.status(400).json({ message: 'Le genre doit être "Homme" ou "Femme"' });
    }

    // Téléphones (validation seulement si fournis)
    const phoneRegex = /^[0-9+\-\s]{8,15}$/;
    if (telephoneEtudiant && telephoneEtudiant.trim() !== '' && !phoneRegex.test(telephoneEtudiant.trim())) {
      return res.status(400).json({ message: 'Format de téléphone étudiant invalide' });
    }
    if (telephonePere && telephonePere.trim() !== '' && !phoneRegex.test(telephonePere.trim())) {
      return res.status(400).json({ message: 'Format de téléphone père invalide' });
    }
    if (telephoneMere && telephoneMere.trim() !== '' && !phoneRegex.test(telephoneMere.trim())) {
      return res.status(400).json({ message: 'Format de téléphone mère invalide' });
    }

    // Nationalité (validation seulement si fournie)
    if (nationalite && nationalite.trim() !== '' && nationalite.trim().length < 2) {
      return res.status(400).json({ message: 'Nationalité invalide' });
    }

    // ===== VÉRIFICATION D'UNICITÉ (SEULEMENT SI LES CHAMPS SONT FOURNIS) =====
    const checks = [];
    
    if (email && email.trim() !== '') {
      checks.push(
        Etudiant.findOne({ 
          email: email.toLowerCase().trim(),
          _id: { $ne: req.params.id }
        })
      );
    } else {
      checks.push(Promise.resolve(null));
    }

    if (codeMassar && codeMassar.trim() !== '') {
      checks.push(
        Etudiant.findOne({ 
          codeMassar: codeMassar.trim(),
          _id: { $ne: req.params.id }
        })
      );
    } else {
      checks.push(Promise.resolve(null));
    }

    if (cin && cin.trim() !== '') {
      checks.push(
        Etudiant.findOne({ 
          cin: cin.trim().toUpperCase(),
          _id: { $ne: req.params.id }
        })
      );
    } else {
      checks.push(Promise.resolve(null));
    }

    const [emailExistant, massarExistant, cinExistant] = await Promise.all(checks);

    if (emailExistant) {
      return res.status(400).json({ message: 'Email déjà utilisé par un autre étudiant' });
    }
    if (massarExistant) {
      return res.status(400).json({ message: 'Code Massar déjà utilisé par un autre étudiant' });
    }
    if (cinExistant) {
      return res.status(400).json({ message: 'CIN déjà utilisé par un autre étudiant' });
    }

    // ===== TRAITEMENT / CONVERSIONS =====
    const toBool = (v) => {
      if (typeof v === 'string') {
        const lowerV = v.toLowerCase().trim();
        if (lowerV === 'true') return true;
        if (lowerV === 'false') return false;
        return Boolean(v);
      }
      if (typeof v === 'boolean') return v;
      return Boolean(v);
    };

    const toNumber = (v) => {
      if (v === undefined || v === null || v === '') return 0;
      const n = parseFloat(v);
      return isNaN(n) ? 0 : n;
    };

    const toDate = (d) => {
      if (!d) return null;
      const date = new Date(d);
      return isNaN(date.getTime()) ? null : date;
    };

    const prixTotalNum = toNumber(prixTotal);
    const pourcentageBourseNum = toNumber(pourcentageBourse);
    
    if (prixTotal !== undefined && prixTotalNum < 0) {
      return res.status(400).json({ message: 'Le prix total ne peut pas être négatif' });
    }
    if (pourcentageBourse !== undefined && (pourcentageBourseNum < 0 || pourcentageBourseNum > 100)) {
      return res.status(400).json({ message: 'Le pourcentage de bourse doit être entre 0 et 100' });
    }

    // Type de paiement
    const typesValides = ['Cash', 'Virement', 'Chèque', 'En ligne'];
    let typePaySelected = etudiantExistant.typePaiement || 'Cash';
    if (typePaiement) {
      if (!typesValides.includes(typePaiement)) {
        return res.status(400).json({
          message: `Type de paiement invalide. Types valides: ${typesValides.join(', ')}`
        });
      }
      typePaySelected = typePaiement;
    }

    // Date de naissance
    let dateNaissanceFormatted = etudiantExistant.dateNaissance;
    if (dateNaissance) {
      dateNaissanceFormatted = toDate(dateNaissance);
      if (!dateNaissanceFormatted) {
        return res.status(400).json({ message: 'Format de date de naissance invalide' });
      }

      // Validation de l'âge seulement si une nouvelle date est fournie
      const aujourdHui = new Date();
      let age = aujourdHui.getFullYear() - dateNaissanceFormatted.getFullYear();
      const m = aujourdHui.getMonth() - dateNaissanceFormatted.getMonth();
      if (m < 0 || (m === 0 && aujourdHui.getDate() < dateNaissanceFormatted.getDate())) age--;
      if (age < 10 || age > 25) {
        return res.status(400).json({ message: 'L\'âge de l\'étudiant doit être entre 10 et 25 ans' });
      }
    }

    // Cours
    let coursArray = etudiantExistant.cours || [];
    if (cours !== undefined) {
      if (typeof cours === 'string') {
        coursArray = cours.split(',').map(c => c.trim()).filter(Boolean);
      } else if (Array.isArray(cours)) {
        coursArray = cours;
      }
    }

    // Conversions booléennes
    const actifBool = actif !== undefined ? toBool(actif) : etudiantExistant.actif;
    const payeBool = paye !== undefined ? toBool(paye) : etudiantExistant.paye;
    const transportBool = transport !== undefined ? toBool(transport) : etudiantExistant.transport;

    console.log('✅ PUT - Données reçues et converties:', {
      cin: { original: cin, converti: cin ? cin.trim().toUpperCase() : etudiantExistant.cin },
      transport: { original: transport, converti: transportBool },
      actif: { original: actif, converti: actifBool },
      paye: { original: paye, converti: payeBool }
    });

    // Image (garder l'ancienne si pas de nouvelle)
    let imagePath = etudiantExistant.image;
    if (req.file) {
      imagePath = `/uploads/${req.file.filename}`;
    }

    // Hash MDP seulement si un nouveau mot de passe est fourni
    let hashedPassword = etudiantExistant.motDePasse;
    if (motDePasse && motDePasse.trim() !== '') {
      hashedPassword = await bcrypt.hash(motDePasse.trim(), 12);
    }

    // ===== MISE À JOUR DE L'ÉTUDIANT =====
    const etudiantData = {
      // Identité (seulement les champs fournis)
      nomComplet: nomComplet.trim(),
      ...(genre && { genre }),
      ...(dateNaissanceFormatted && { dateNaissance: dateNaissanceFormatted }),
      ...(lieuNaissance && { lieuNaissance: lieuNaissance.trim() }),
      ...(nationalite && { nationalite: nationalite.trim() }),
      ...(cin && cin.trim() !== '' && { cin: cin.trim().toUpperCase() }),

      // Parents (seulement les champs fournis)
      ...(nomCompletPere && { nomCompletPere: nomCompletPere.trim() }),
      ...(nomCompletMere && { nomCompletMere: nomCompletMere.trim() }),
      ...(travailPere !== undefined && { travailPere: (travailPere || '').trim() }),
      ...(travailMere !== undefined && { travailMere: (travailMere || '').trim() }),

      // Contact (seulement les champs fournis)
      ...(telephoneEtudiant && { telephoneEtudiant: telephoneEtudiant.trim() }),
      ...(telephonePere !== undefined && { telephonePere: (telephonePere || '').trim() }),
      ...(telephoneMere !== undefined && { telephoneMere: (telephoneMere || '').trim() }),

      // Scolarité (seulement les champs fournis)
      ...(codeMassar && { codeMassar: codeMassar.trim() }),
      ...(adresse !== undefined && { adresse: (adresse || '').trim() }),
      ...(email && { email: email.toLowerCase().trim() }),
      motDePasse: hashedPassword,
      ...(niveau && { niveau: niveau.trim() }),
      transport: transportBool,

      // Divers
      cours: coursArray,
      image: imagePath,
      actif: actifBool,

      // Paiement (seulement les champs fournis)
      ...(prixTotal !== undefined && { prixTotal: prixTotalNum }),
      paye: payeBool,
      ...(pourcentageBourse !== undefined && { pourcentageBourse: pourcentageBourseNum }),
      typePaiement: typePaySelected,
      ...(anneeScolaire && { anneeScolaire: anneeScolaire.trim() })
    };

    console.log('✅ Données finales avant modification:', {
      cin: etudiantData.cin,
      transport: etudiantData.transport,
      actif: etudiantData.actif,
      paye: etudiantData.paye
    });

    const etudiantModifie = await Etudiant.findByIdAndUpdate(
      req.params.id,
      etudiantData,
      { new: true, runValidators: true }
    );

    // Réponse (sans mot de passe)
    const etudiantResponse = etudiantModifie.toObject();
    delete etudiantResponse.motDePasse;

    const montantBourse = (etudiantModifie.prixTotal * etudiantModifie.pourcentageBourse) / 100;
    const montantAPayer = etudiantModifie.prixTotal - montantBourse;

    res.json({
      message: 'Étudiant modifié avec succès',
      etudiant: etudiantResponse,
      infosPaiement: {
        montantTotal: etudiantModifie.prixTotal,
        montantBourse: montantBourse,
        montantAPayer: montantAPayer,
        pourcentageBourse: etudiantModifie.pourcentageBourse,
        typePaiement: etudiantModifie.typePaiement,
        statutPaiement: etudiantModifie.paye ? 'Payé' : (etudiantModifie.prixTotal === 0 ? 'Gratuit' : 'En attente')
      },
      metadata: {
        anneeScolaire: etudiantModifie.anneeScolaire,
        niveau: etudiantModifie.niveau,
        transport: etudiantModifie.transport,
        nombreCours: etudiantModifie.cours.length,
        dateModification: new Date()
      }
    });

  } catch (err) {
    console.error('❌ Erreur modification étudiant:', err);

    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: 'Erreur de validation', errors });
    }

    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      const fieldNames = { 
        email: 'Email', 
        codeMassar: 'Code Massar',
        cin: 'CIN'
      };
      return res.status(400).json({
        message: `${fieldNames[field] || field} déjà utilisé par un autre étudiant`
      });
    }

    if (err.name === 'CastError') {
      return res.status(400).json({ message: `Format invalide pour le champ ${err.path}` });
    }

    res.status(500).json({
      message: 'Erreur interne du serveur',
      error: process.env.NODE_ENV === 'development' ? err.message : 'Une erreur est survenue'
    });
  }
});
}

exports.patch2655 = function({ app, authAdminOrPaiementManager, Etudiant }){
app.patch('/api/etudiants/:id/finance', authAdminOrPaiementManager, async (req, res) => {
  try {
    const { prixTotal, paye, pourcentageBourse, typePaiement } = req.body;
    
    // Validation
    if (prixTotal < 0) {
      return res.status(400).json({ message: 'Le prix total ne peut pas être négatif' });
    }
    if (pourcentageBourse < 0 || pourcentageBourse > 100) {
      return res.status(400).json({ message: 'Le pourcentage de bourse doit être entre 0 et 100' });
    }
    
    const typesValides = ['Cash', 'Virement', 'Chèque', 'En ligne'];
    if (typePaiement && !typesValides.includes(typePaiement)) {
      return res.status(400).json({ message: 'Type de paiement invalide' });
    }
    
    const updateData = {};
    if (prixTotal !== undefined) updateData.prixTotal = prixTotal;
    if (paye !== undefined) updateData.paye = paye;
    if (pourcentageBourse !== undefined) updateData.pourcentageBourse = pourcentageBourse;
    if (typePaiement) updateData.typePaiement = typePaiement;
    
    const etudiant = await Etudiant.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }
    
    res.json({
      message: 'Informations financières mises à jour',
      etudiant: etudiant
    });
    
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.patch3764 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.patch('/api/etudiants/:id/actif', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id);
    if (!etudiant) return res.status(404).json({ message: 'Étudiant non trouvé' });

    etudiant.actif = !etudiant.actif;
    await etudiant.save();

    res.json(etudiant);
  } catch (err) {
    console.error('Erreur PATCH actif:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.delete4383 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.delete('/api/etudiants/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id);
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // ✅ Au lieu de supprimer, on met à jour :
    etudiant.hidden = true;      // Marquer comme caché
    etudiant.cours = [];          // Vider les cours
    etudiant.actif = false;       // Désactiver aussi (optionnel)
    
    await etudiant.save();
    
    res.json({ 
      message: 'Étudiant archivé avec succès',
      etudiant: etudiant 
    });
    
  } catch (err) {
    console.error('Erreur soft delete:', err);
    res.status(500).json({ message: 'Erreur lors de l\'archivage' });
  }
});
}

exports.get4408 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants/filtered', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const role = req.user.role;
    let query = { hidden: { $ne: true } }; // ✅ Exclure les cachés
    
    if (role === 'inscripteur') {
      query.creeParInscripteur = req.user.id;
    }
    
    const etudiants = await Etudiant.find(query)
      .populate('creeParAdmin', 'nom prenom')
      .populate('creeParInscripteur', 'nom prenom');
      
    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.patch4426 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.patch('/api/etudiants/:id/restore', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id);
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    etudiant.hidden = false;  // Rendre visible à nouveau
    etudiant.actif = true;    // Réactiver
    
    await etudiant.save();
    
    res.json({ 
      message: 'Étudiant restauré avec succès',
      etudiant: etudiant 
    });
    
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la restauration' });
  }
});
}

exports.get4449 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants/archives', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const role = req.user.role;
    let query = { hidden: true }; // Seulement les cachés
    
    if (role === 'inscripteur') {
      query.creeParInscripteur = req.user.id;
    }
    
    const etudiants = await Etudiant.find(query)
      .populate('creeParAdmin', 'nom prenom')
      .populate('creeParInscripteur', 'nom prenom')
      .sort({ updatedAt: -1 }); // Les plus récents d'abord
      
    res.json(etudiants);
  } catch (err) {
    console.error('Erreur archives:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.patch4471 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.patch('/api/etudiants/:id/restore', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id);
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    etudiant.hidden = false;
    etudiant.actif = true;
    // NE PAS restaurer les cours automatiquement - ils sont vides
    
    await etudiant.save();
    
    res.json({ 
      message: 'Étudiant restauré avec succès',
      etudiant: etudiant 
    });
    
  } catch (err) {
    console.error('Erreur restore:', err);
    res.status(500).json({ message: 'Erreur lors de la restauration' });
  }
});
}

exports.delete4497 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.delete('/api/etudiants/:id/permanent', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id);
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // Vérifier que l'étudiant est bien hidden
    if (!etudiant.hidden) {
      return res.status(400).json({ 
        message: 'Seuls les étudiants archivés peuvent être supprimés définitivement' 
      });
    }

    await Etudiant.findByIdAndDelete(req.params.id);
    
    res.json({ message: 'Étudiant supprimé définitivement' });
    
  } catch (err) {
    console.error('Erreur suppression permanente:', err);
    res.status(500).json({ message: 'Erreur lors de la suppression' });
  }
});
}

exports.put4966 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.put('/api/etudiants/:id/autorisation', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { id } = req.params;
    const { autorise } = req.body;

    if (typeof autorise !== 'boolean') {
      return res.status(400).json({ 
        message: 'Le champ autorise doit être un booléen' 
      });
    }

    const etudiant = await Etudiant.findByIdAndUpdate(
      id,
      { autorise },
      { new: true }
    ).select('-motDePasse');

    if (!etudiant) {
      return res.status(404).json({ 
        message: 'Étudiant non trouvé' 
      });
    }

    res.json({
      message: `Étudiant ${autorise ? 'autorisé' : 'non autorisé'} avec succès`,
      etudiant
    });

  } catch (err) {
    console.error('Erreur lors de la mise à jour de l\'autorisation:', err);
    res.status(500).json({ 
      message: 'Erreur serveur', 
      error: err.message 
    });
  }
});
}

exports.get5014 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiants = await Etudiant.find()
      .select('-motDePasse') // Masquer le mot de passe
      .populate('creeParAdmin', 'nom email')
      .populate('creeParInscripteur', 'nom email')
      .sort({ createdAt: -1 });
    
    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get5050 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiant = await Etudiant.findById(req.params.id)
      .populate('creeParAdmin', 'nom email')
      .populate('creeParInscripteur', 'nom email');
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }
    
    res.json(etudiant);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
}

exports.get9521 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants/search', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { q } = req.query;
    console.log('Recherche pour:', q); // Debug
    
    if (!q || q.length < 2) {
      return res.json([]);
    }

    // Version simple sans regex qui peut causer des erreurs
    const students = await Etudiant.find({})
      .select('nomComplet nom email cours _id')
      .limit(50);

    console.log('Étudiants trouvés:', students.length); // Debug

    // Filtrer en JavaScript plutôt qu'avec MongoDB regex
    const filtered = students.filter(student => {
      const nomComplet = (student.nomComplet || '').toLowerCase();
      const nom = (student.nom || '').toLowerCase();
      const email = (student.email || '').toLowerCase();
      const queryLower = q.toLowerCase();
      
      return nomComplet.includes(queryLower) ||
             nom.includes(queryLower) ||
             email.includes(queryLower);
    }).slice(0, 20);

    res.json(filtered);
  } catch (err) {
    console.error('ERREUR COMPLÈTE:', err);
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});
}

exports.get9584 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants/par-cours/:coursNom', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const coursNom = req.params.coursNom;
    const etudiants = await Etudiant.find({ 
      cours: coursNom,
      actif: true 
    }).select('nomComplet email cours');
    
    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.patch10013 = function({ app, authAdminOrPaiementManager, Etudiant }){
app.patch('/api/etudiants/:id/finance', authAdminOrPaiementManager, async (req, res) => {
  try {
    const { prixTotal, paye, pourcentageBourse, typePaiement } = req.body;
    
    const updateData = {};
    if (prixTotal !== undefined) updateData.prixTotal = parseFloat(prixTotal);
    if (paye !== undefined) updateData.paye = Boolean(paye);
    if (pourcentageBourse !== undefined) updateData.pourcentageBourse = parseFloat(pourcentageBourse);
    if (typePaiement) updateData.typePaiement = typePaiement;
    
    const etudiant = await Etudiant.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!etudiant) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }
    
    res.json({
      message: 'Informations financières mises à jour',
      etudiant: etudiant
    });
    
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});
}

exports.get10043 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant }){
app.get('/api/etudiants/filtered', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const userRole = req.userRole;
    
    let selectFields = '-motDePasse';
    
    if (userRole === 'inscripteur') {
      selectFields = '-motDePasse -prixTotal -paye -pourcentageBourse -typePaiement -dateReglement';
    }
    
    const etudiants = await Etudiant.find()
      .select(selectFields)
      .populate('creeParAdmin', 'nom email')
      .populate('creeParInscripteur', 'nom email')
      .sort({ createdAt: -1 });
    
    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.put11807 = function({ app, authInscripteur, Etudiant, Payment }){
app.put('/api/etudiants/:id/frais-inscription', authInscripteur, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      montantTotal,
      montantPaye,
      paye,
      typePaiement
    } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'ID étudiant requis'
      });
    }

    const etudiant = await Etudiant.findById(id);
    if (!etudiant) {
      return res.status(404).json({
        success: false,
        message: 'Étudiant non trouvé'
      });
    }

    // Mettre à jour les frais d'inscription
    await etudiant.updateFraisInscription({
      montantTotal: parseFloat(montantTotal || etudiant.fraisInscription),
      montantPaye: parseFloat(montantPaye || etudiant.fraisInscriptionMontantPaye),
      paye: paye || etudiant.fraisInscriptionPaye,
      typePaiement: typePaiement || etudiant.fraisInscriptionTypePaiement
    });

    // Si un paiement a été fait, créer un enregistrement
    const montantPayeNum = parseFloat(montantPaye || 0);
    if (montantPayeNum > 0) {
      // Créer une date de début pour aujourd'hui
      const moisDebut = new Date();
      
      const paymentData = {
        etudiant: id,
        montantTotal: etudiant.fraisInscription,
        montantPaye: montantPayeNum,
        montantRestant: Math.max(0, etudiant.fraisInscription - montantPayeNum),
        typePaiement: typePaiement || 'Cash',
        type: 'frais_inscription',
        note: `Frais d'inscription - ${etudiant.nomComplet}`,
        anneeScolaire: etudiant.anneeScolaire,
        creeParInscripteur: req.inscripteurId,
        // Ajouter les champs requis pour le modèle Payment
        nombreMois: 1,
        moisDebut: moisDebut,
        // Créer un tableau moisConcernes vide pour les frais d'inscription
        moisConcernes: [{
          mois: moisDebut.toISOString().slice(0, 7), // Format YYYY-MM
          nomMois: `Frais inscription ${moisDebut.getFullYear()}`,
          montantDu: etudiant.fraisInscription,
          montantPaye: montantPayeNum,
          montantRestant: Math.max(0, etudiant.fraisInscription - montantPayeNum),
          payeComplet: (montantPayeNum >= etudiant.fraisInscription)
        }]
      };

      await Payment.create(paymentData);
    }

    res.json({
      success: true,
      message: 'Frais d\'inscription mis à jour',
      etudiant,
      fraisInscriptionRestant: etudiant.fraisInscriptionRestant
    });

  } catch (err) {
    console.error('Erreur frais inscription:', err);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: err.message
    });
  }
});
}

exports.get12095 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant }){
app.get('/api/etudiants/:id/fiche-sante', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiantId = req.params.id;

    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ error: 'Étudiant introuvable' });
    }

    // Infos de l'étudiant utilisées pour pré-remplir la fiche et le PDF
    // (nom, date de naissance pour l'âge, coordonnées des parents)
    const infosEtudiant = {
      nomComplet: etudiant.nomComplet,
      dateNaissance: etudiant.dateNaissance,
      telephoneEtudiant: etudiant.telephoneEtudiant,
      nomCompletPere: etudiant.nomCompletPere,
      telephonePere: etudiant.telephonePere,
      nomCompletMere: etudiant.nomCompletMere,
      telephoneMere: etudiant.telephoneMere
    };

    let doc = await DocumentEtudiant.findOne({ etudiant: etudiantId, type: 'sante' });

    if (!doc) {
      // Pas encore de fiche santé -> on renvoie un modèle pré-rempli depuis l'étudiant
      return res.json({
        existe: false,
        etudiant: infosEtudiant,
        data: {
          contactUrgenceNom: '',
          contactUrgenceLien: '',
          contactUrgenceTel: '',
          asthme: false,
          diabete: false,
          ellipse: false,
          migraine: false,
          hernie: false,
          varicelle: false,
          rougeole: false,
          troubleComportement: false,
          troubleComportementType: '',
          troubleAttention: false,
          troubleAttentionType: '',
          santeMentale: '',
          autre: '',
          hospitalise: false,
          hospitaliseDate: null,
          hospitaliseDescription: '',
          suiviProfessionnel: false,
          suiviProfessionnelDetails: ''
        },
        complet: false
      });
    }

    res.json({
      existe: true,
      _id: doc._id,
      etudiant: infosEtudiant,
      data: doc.data,
      complet: doc.complet,
      dernierModifiePar: doc.dernierModifiePar,
      dernierModifieParRole: doc.dernierModifieParRole,
      updatedAt: doc.updatedAt
    });

  } catch (err) {
    console.error('❌ Erreur récupération fiche santé:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put12168 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant }){
app.put('/api/etudiants/:id/fiche-sante', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiantId = req.params.id;
    const { data, complet } = req.body;

    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ error: 'Étudiant introuvable' });
    }

    // Récupérer le nom + rôle de la personne connectée (admin ou manager)
    const modifiePar = req.user?.nom || req.user?.nomComplet || 'Inconnu';
    const modifieParRole = req.userRole || req.role || 'admin';

    let doc = await DocumentEtudiant.findOne({ etudiant: etudiantId, type: 'sante' });

    if (doc) {
      // Sauvegarder l'ancienne version dans l'historique avant d'écraser
      doc.historique.push({
        data: doc.data,
        modifiePar: doc.dernierModifiePar,
        modifieParRole: doc.dernierModifieParRole,
        dateModification: doc.updatedAt
      });

      doc.data = data;
      doc.complet = complet === true;
      doc.dernierModifiePar = modifiePar;
      doc.dernierModifieParRole = modifieParRole;

      await doc.save();
      console.log('✅ Fiche santé mise à jour pour:', etudiant.nomComplet);

    } else {
      // Première création, pas d'historique
      doc = await DocumentEtudiant.create({
        etudiant: etudiantId,
        type: 'sante',
        data: data,
        complet: complet === true,
        dernierModifiePar: modifiePar,
        dernierModifieParRole: modifieParRole,
        historique: []
      });
      console.log('✅ Fiche santé créée pour:', etudiant.nomComplet);
    }

    res.json({ message: 'Fiche santé enregistrée avec succès', doc });

  } catch (err) {
    console.error('❌ Erreur enregistrement fiche santé:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get12224 = function({ app, authAdminOrInscripteurOrPaiementManager, DocumentEtudiant }){
app.get('/api/etudiants/:id/fiche-sante/historique', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiantId = req.params.id;

    const doc = await DocumentEtudiant.findOne({ etudiant: etudiantId, type: 'sante' });
    if (!doc) {
      return res.json({ historique: [] });
    }

    res.json({ historique: doc.historique });

  } catch (err) {
    console.error('❌ Erreur récupération historique fiche santé:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get12241 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant }){
app.get('/api/etudiants/:id/reglement', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiantId = req.params.id;

    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ error: 'Étudiant introuvable' });
    }

    const infosEtudiant = {
      nomComplet: etudiant.nomComplet,
      nomCompletPere: etudiant.nomCompletPere,
      nomCompletMere: etudiant.nomCompletMere
    };

    let doc = await DocumentEtudiant.findOne({ etudiant: etudiantId, type: 'reglement' });

    if (!doc) {
      return res.json({
        existe: false,
        etudiant: infosEtudiant,
        data: {
          nomSignataire: '',
          accepte: false,
          dateSignature: null
        },
        complet: false
      });
    }

    res.json({
      existe: true,
      _id: doc._id,
      etudiant: infosEtudiant,
      data: doc.data,
      complet: doc.complet,
      dernierModifiePar: doc.dernierModifiePar,
      dernierModifieParRole: doc.dernierModifieParRole,
      updatedAt: doc.updatedAt
    });

  } catch (err) {
    console.error('❌ Erreur récupération règlement intérieur:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put12289 = function({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant }){
app.put('/api/etudiants/:id/reglement', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiantId = req.params.id;
    const { data, complet } = req.body;

    const etudiant = await Etudiant.findById(etudiantId);
    if (!etudiant) {
      return res.status(404).json({ error: 'Étudiant introuvable' });
    }

    const modifiePar = req.user?.nom || req.user?.nomComplet || 'Inconnu';
    const modifieParRole = req.userRole || req.role || 'admin';

    let doc = await DocumentEtudiant.findOne({ etudiant: etudiantId, type: 'reglement' });

    if (doc) {
      doc.historique.push({
        data: doc.data,
        modifiePar: doc.dernierModifiePar,
        modifieParRole: doc.dernierModifieParRole,
        dateModification: doc.updatedAt
      });

      doc.data = data;
      doc.complet = complet === true;
      doc.dernierModifiePar = modifiePar;
      doc.dernierModifieParRole = modifieParRole;

      await doc.save();
      console.log('✅ Règlement intérieur mis à jour pour:', etudiant.nomComplet);

    } else {
      doc = await DocumentEtudiant.create({
        etudiant: etudiantId,
        type: 'reglement',
        data: data,
        complet: complet === true,
        dernierModifiePar: modifiePar,
        dernierModifieParRole: modifieParRole,
        historique: []
      });
      console.log('✅ Règlement intérieur créé pour:', etudiant.nomComplet);
    }

    res.json({ message: 'Règlement intérieur enregistré avec succès', doc });

  } catch (err) {
    console.error('❌ Erreur enregistrement règlement intérieur:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get12342 = function({ app, authAdminOrInscripteurOrPaiementManager, DocumentEtudiant }){
app.get('/api/etudiants/:id/reglement/historique', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const etudiantId = req.params.id;

    const doc = await DocumentEtudiant.findOne({ etudiant: etudiantId, type: 'reglement' });
    if (!doc) {
      return res.json({ historique: [] });
    }

    res.json({ historique: doc.historique });

  } catch (err) {
    console.error('❌ Erreur récupération historique règlement intérieur:', err);
    res.status(500).json({ error: err.message });
  }
});
}
