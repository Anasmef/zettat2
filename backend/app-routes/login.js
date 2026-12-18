
exports.post299 = function({ app, Admin, bcrypt, jwt, Parent, Inscripteur, PaiementManager, Professeur, Etudiant }){
app.post('/api/login', async (req, res) => {
  try {
    console.log('🔐 Tentative de connexion reçue');



    const { email, motDePasse } = req.body;

    if (!email || !motDePasse) {
      console.log('❌ Données manquantes');
      return res.status(400).json({
        message: 'Email et mot de passe sont requis'
      });
    }

    const normalizedEmail = email.toLowerCase().trim();


    // ─── Helper : vérifier minutesAcces (silencieux) ──────────
    const checkMinutesAcces = (user) => {
      if (
        user.minutesAcces !== undefined &&
        user.minutesAcces !== null &&
        user.minutesAcces > 0 &&
        user.lastSeen
      ) {
        const minutesDepuis = (new Date() - new Date(user.lastSeen)) / 60000;
        console.log(`⏱ Minutes depuis dernière connexion: ${minutesDepuis.toFixed(1)} min`);
        console.log(`⏱ Minutes autorisées: ${user.minutesAcces} min`);

        if (minutesDepuis < user.minutesAcces) {
          console.log(`🔒 Accès bloqué silencieusement`);
          return { blocked: true };
        }
      }
      return { blocked: false };
    };

    // ─────────────────────────────────────────────────────────
    // 1. ADMIN
    // ─────────────────────────────────────────────────────────
    console.log('🔍 Recherche admin...');
    const admin = await Admin.findOne({ email: normalizedEmail });
    console.log('👤 Admin trouvé:', !!admin);

    if (admin && await bcrypt.compare(motDePasse, admin.motDePasse)) {
      console.log('✅ Mot de passe admin correct');

      const check = checkMinutesAcces(admin);
      if (check.blocked) { res.locals.diag = 'ACCESS_LIMIT';
        return res.status(401).json({ message: 'Email ou mot de passe incorrect' });
      }

      admin.lastSeen = new Date();
      await admin.save();

      console.log('✅ Admin authentifié avec succès');
      const token = jwt.sign(
        { id: admin._id, role: 'admin' },
        'jwt_secret_key',
        { expiresIn: '7d' }
      );

      const adminSafe = { ...admin.toObject() };
      delete adminSafe.motDePasse;

      return res.json({
        user: adminSafe,
        token,
        role: 'admin'
      });
    }

    // ─────────────────────────────────────────────────────────
    // 2. PARENT
    // ─────────────────────────────────────────────────────────
    console.log('🔍 Recherche parent...');
    const parent = await Parent.findOne({ email: normalizedEmail });
    console.log('👨‍👩‍👧 Parent trouvé:', !!parent);

    if (parent) {
      const passwordMatch = await parent.comparePassword(motDePasse);


      if (passwordMatch) {
        if (!parent.actif) {
          console.log('❌ Parent inactif');
          return res.status(403).json({
            message: '⛔ Votre compte est inactif. Contactez l\'administration.'
          });
        }

        console.log('✅ Parent authentifié avec succès');
        parent.lastSeen = new Date();
        await parent.save();

        const token = jwt.sign(
          { id: parent._id, role: 'parent' },
          'jwt_secret_key',
          { expiresIn: '7d' }
        );

        const parentSafe = parent.toSafeObject();

        return res.json({
          user: parentSafe,
          token,
          role: 'parent'
        });
      }
    }

    // ─────────────────────────────────────────────────────────
    // 3. INSCRIPTEUR
    // ─────────────────────────────────────────────────────────
    console.log('🔍 Recherche inscripteur...');
    const inscripteur = await Inscripteur.findOne({ email: normalizedEmail });
    console.log('📝 Inscripteur trouvé:', !!inscripteur);

    if (inscripteur && await bcrypt.compare(motDePasse, inscripteur.motDePasse)) {
      if (!inscripteur.actif) {
        console.log('❌ Inscripteur inactif');
        return res.status(403).json({
          message: '⛔ Votre compte inscripteur est inactif. Contactez l\'administration.'
        });
      }

      const check = checkMinutesAcces(inscripteur);
      if (check.blocked) { res.locals.diag = 'ACCESS_LIMIT';
        return res.status(401).json({ message: 'Email ou mot de passe incorrect' });
      }

      console.log('✅ Inscripteur authentifié avec succès');
      inscripteur.lastSeen = new Date();
      await inscripteur.save();

      const token = jwt.sign(
        { id: inscripteur._id, role: 'inscripteur' },
        'jwt_secret_key',
        { expiresIn: '7d' }
      );

      const inscripteurSafe = { ...inscripteur.toObject() };
      delete inscripteurSafe.motDePasse;

      return res.json({
        user: inscripteurSafe,
        token,
        role: 'inscripteur'
      });
    }

    // ─────────────────────────────────────────────────────────
    // 4. PAIEMENT MANAGER
    // ─────────────────────────────────────────────────────────
    console.log('🔍 Recherche gestionnaire de paiement...');
    const paiementManager = await PaiementManager.findOne({ email: normalizedEmail });
    console.log('💳 PaiementManager trouvé:', !!paiementManager);

    if (paiementManager) {
      console.log('🔐 Vérification mot de passe gestionnaire...');
      const passwordMatch = await paiementManager.comparePassword(motDePasse);


      if (passwordMatch) {
        if (!paiementManager.actif) {
          console.log('❌ Gestionnaire inactif');
          return res.status(403).json({
            message: '⛔ Votre compte gestionnaire est inactif. Contactez l\'administration.'
          });
        }

        const check = checkMinutesAcces(paiementManager);
        if (check.blocked) { res.locals.diag = 'ACCESS_LIMIT';
          return res.status(401).json({ message: 'Email ou mot de passe incorrect' });
        }

        console.log('✅ Gestionnaire authentifié avec succès');
        paiementManager.lastSeen = new Date();
        await paiementManager.save();

        const token = jwt.sign(
          { id: paiementManager._id, role: 'paiement_manager' },
          'jwt_secret_key',
          { expiresIn: '7d' }
        );

        const managerSafe = paiementManager.toSafeObject
          ? paiementManager.toSafeObject()
          : (() => {
              const obj = paiementManager.toObject();
              delete obj.motDePasse;
              return obj;
            })();

        return res.json({
          user: managerSafe,
          token,
          role: 'paiement_manager'
        });
      }
    }

    // ─────────────────────────────────────────────────────────
    // 5. PROFESSEUR
    // ─────────────────────────────────────────────────────────
    if (typeof Professeur !== 'undefined') {
      console.log('🔍 Recherche professeur...');
      
      let professeur = await Professeur.findOne({
        email: normalizedEmail
      });

      if (!professeur && normalizedEmail) {

        const matches = await Professeur.find({
          $expr: {
            $eq: [
              {
                $toLower: {
                  $trim: {
                    input: '$email'
                  }
                }
              },
              {
                $literal: normalizedEmail
              }
            ]
          }
        }).limit(2);

        if (matches.length === 1) {
          professeur = matches[0];
        }

        if (matches.length > 1) {
          res.locals.duplicate = true;
        }

        if (matches.length > 1) {
          console.warn('PROF_EMAIL_DUPLICATE');
        }
      }
  
      console.log('👨‍🏫 Professeur trouvé:', !!professeur);

      
      res.locals.diag = res.locals.duplicate ? 'PROF_DUPLICATE' :
        professeur
          ? 'PROF_PASSWORD'
          : 'NO_PROF_MATCH';

      if (professeur && await professeur.comparePassword(motDePasse)) {
        if (!professeur.actif) {

          res.locals.inactive = true;
          res.locals.diag = 'PROF_INACTIVE';
          return res.status(403).json({
            message: '⛔️ Votre compte est inactif. Veuillez contacter l\'administration.'
          });
        }

        console.log('✅ Professeur authentifié avec succès');
        professeur.lastSeen = new Date();
        await professeur.save();

        const token = jwt.sign(
          { id: professeur._id, role: 'prof' },
          'jwt_secret_key',
          { expiresIn: '7d' }
        );

        const professeurSafe = professeur.toSafeObject
          ? professeur.toSafeObject()
          : (() => {
              const obj = professeur.toObject();
              delete obj.motDePasse;
              return obj;
            })();

        return res.json({
          user: professeurSafe,
          token,
          role: 'prof'
        });
      }
    }

    // ─────────────────────────────────────────────────────────
    // 6. ETUDIANT
    // ─────────────────────────────────────────────────────────
    if (typeof Etudiant !== 'undefined') {
      console.log('🔍 Recherche étudiant...');
      const etudiant = await Etudiant.findOne({ email: normalizedEmail });
      console.log('🎓 Etudiant trouvé:', !!etudiant);

      if (etudiant && await bcrypt.compare(motDePasse, etudiant.motDePasse)) {
        if (!etudiant.actif) {
          return res.status(403).json({
            message: '⛔️ Votre compte est désactivé. Contactez l\'administration.'
          });
        }

        console.log('✅ Etudiant authentifié avec succès');
        etudiant.lastSeen = new Date();
        await etudiant.save();

        const token = jwt.sign(
          { id: etudiant._id, role: 'etudiant' },
          'jwt_secret_key',
          { expiresIn: '7d' }
        );

        const etudiantSafe = { ...etudiant.toObject() };
        delete etudiantSafe.motDePasse;

        return res.json({
          user: etudiantSafe,
          token,
          role: 'etudiant'
        });
      }
    }

    // ─────────────────────────────────────────────────────────
    // Aucune correspondance
    // ─────────────────────────────────────────────────────────
    console.log('❌ Aucune correspondance trouvée');
    return res.status(401).json({
      message: 'Email ou mot de passe incorrect'
    });

  } catch (error) { res.locals.diag = /^Mongo/.test(error.name) ? 'DB-001' : 'LOGIN_SERVER';
    console.error('💥 Erreur lors de la connexion:', error);
    console.error('Stack trace:', error.stack);
    return res.status(500).json({
      message: 'Erreur serveur lors de la connexion',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});
}
