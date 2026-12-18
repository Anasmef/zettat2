
exports.get1872 = function({ app, authParent, Parent, Bulletin }){
app.get('/api/bulletins/etudiant/:enfantId', authParent, async (req, res) => {
  try {
    const { enfantId } = req.params;
    const { semestre, anneeScolaire, cours } = req.query;
    
    // Vérifier que cet enfant appartient bien au parent connecté
    const parent = await Parent.findById(req.userId);
    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé' });
    }

    const isParentOfChild = parent.enfants.some(
      e => e.toString() === enfantId
    );

    if (!isParentOfChild) {
      return res.status(403).json({ message: 'Accès non autorisé à cet enfant' });
    }

    // Récupérer les bulletins
    const bulletins = await Bulletin.find({ 
      etudiant: enfantId,
      ...(cours && { cours }),
      ...(semestre && { semestre }),
      ...(anneeScolaire && { anneeScolaire: anneeScolaire || '2025/2026' })
    })
      .populate('professeur', 'nom matiere')
      .sort({ cours: 1, semestre: 1, matiere: 1 });
    
    // Calculer les moyennes par cours
    const coursUniques = [...new Set(bulletins.map(b => b.cours))];
    const moyennesParCours = {};
    
    for (const c of coursUniques) {
      const bulletinsCours = bulletins.filter(b => b.cours === c);
      
      // Grouper par semestre
      const s1 = bulletinsCours.filter(b => b.semestre === 'S1');
      const s2 = bulletinsCours.filter(b => b.semestre === 'S2');
      const annee = bulletinsCours.filter(b => b.semestre === 'Année');
      
      const calculMoyenne = (bulletinsArray) => {
        if (bulletinsArray.length === 0) return null;
        const somme = bulletinsArray.reduce((acc, b) => acc + (b.moyenneMatiere || 0), 0);
        return (somme / bulletinsArray.length).toFixed(2);
      };
      
      moyennesParCours[c] = {
        moyenneS1: calculMoyenne(s1),
        moyenneS2: calculMoyenne(s2),
        moyenneAnnee: calculMoyenne(annee),
        moyenneFinale: (s1.length > 0 && s2.length > 0) 
          ? ((parseFloat(calculMoyenne(s1)) + parseFloat(calculMoyenne(s2))) / 2).toFixed(2)
          : null
      };
    }
    
    res.json({ 
      bulletins, 
      moyennesParCours
    });
  } catch (err) {
    console.error('Erreur récupération bulletins enfant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get2988 = function({ app, authAdmin, Bulletin }){
app.get('/api/bulletins', authAdmin, async (req, res) => {
  try {
    const bulletins = await Bulletin.find()
      .populate('etudiant', 'nomComplet email niveau')
      .populate('professeur', 'nom matiere')
      .sort({ cours: 1, anneeScolaire: -1, createdAt: -1 });

    res.json(bulletins);
  } catch (err) {
    console.error('Erreur récupération bulletins admin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.post3003 = function({ app, authProfesseur, Professeur, Etudiant, Bulletin }){
app.post('/api/bulletins', authProfesseur, async (req, res) => {
  try {
    const { 
      etudiant, 
      cours, 
      semestre,
      noteControleContinu, 
      noteExamen,
      remarque,
      nombreAbsences 
    } = req.body;

    // Validation
    if (!etudiant || !cours || !semestre) {
      return res.status(400).json({ 
        message: 'Données manquantes: etudiant, cours, semestre requis' 
      });
    }

    // Récupérer le professeur pour obtenir sa matière
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    // ✅ Récupérer l'étudiant pour obtenir son année scolaire
    const etudiantData = await Etudiant.findById(etudiant);
    if (!etudiantData) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // ✅ Vérifier que l'étudiant a une année scolaire
    if (!etudiantData.anneeScolaire) {
      return res.status(400).json({ 
        message: 'L\'étudiant n\'a pas d\'année scolaire définie' 
      });
    }

    // ✅ Utiliser l'année scolaire de l'étudiant
    const anneeScolaire = etudiantData.anneeScolaire;

    // ✅ Chercher un bulletin existant pour CE PROFESSEUR et CETTE MATIÈRE
    let bulletin = await Bulletin.findOne({
      etudiant,
      cours,
      matiere: professeur.matiere,
      semestre,
      anneeScolaire // Utilise l'année scolaire de l'étudiant
    });

    if (bulletin) {
      // Mettre à jour le bulletin existant
      bulletin.noteControleContinu = noteControleContinu || 0;
      bulletin.noteExamen = noteExamen || 0;
      bulletin.remarque = remarque || '';
      bulletin.nombreAbsences = nombreAbsences || 0;
      
      await bulletin.save();
    } else {
      // Créer un nouveau bulletin
      bulletin = new Bulletin({
        etudiant,
        professeur: req.professeurId,
        cours,
        matiere: professeur.matiere,
        semestre,
        anneeScolaire, // ✅ Année scolaire de l'étudiant
        noteControleContinu: noteControleContinu || 0,
        noteExamen: noteExamen || 0,
        remarque: remarque || '',
        nombreAbsences: nombreAbsences || 0
      });

      await bulletin.save();
    }

    const bulletinPopulated = await Bulletin.findById(bulletin._id)
      .populate('etudiant', 'nomComplet email niveau anneeScolaire')
      .populate('professeur', 'nom matiere');

    res.json(bulletinPopulated);
  } catch (err) {
    console.error('Erreur création bulletin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get3090 = function({ app, authProfesseur, Professeur, Bulletin }){
app.get('/api/bulletins/professeur', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    const bulletins = await Bulletin.find({ 
      professeur: req.professeurId,
      matiere: professeur.matiere 
    })
      .populate('etudiant', 'nomComplet email niveau')
      .populate('professeur', 'nom matiere')
      .sort({ cours: 1, createdAt: -1 });

    res.json(bulletins);
  } catch (err) {
    console.error('Erreur récupération bulletins:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get3113 = function({ app, authEtudiant, Bulletin }){
app.get('/api/bulletins/etudiant/me', authEtudiant, async (req, res) => {
  try {
    const { semestre, anneeScolaire, cours } = req.query;
    
    const bulletins = await Bulletin.find({ 
      etudiant: req.utilisateur.id,
      ...(cours && { cours }),
      ...(semestre && { semestre }),
      ...(anneeScolaire && { anneeScolaire })
    })
      .populate('professeur', 'nom matiere')
      .sort({ cours: 1, matiere: 1 });
    
    // ✅ Calculer la moyenne générale pour chaque cours
    const coursUniques = [...new Set(bulletins.map(b => b.cours))];
    const moyennesParCours = {};
    
    for (const c of coursUniques) {
      const bulletinsCours = bulletins.filter(b => b.cours === c);
      
      // Grouper par semestre
      const s1 = bulletinsCours.filter(b => b.semestre === 'S1');
      const s2 = bulletinsCours.filter(b => b.semestre === 'S2');
      const annee = bulletinsCours.filter(b => b.semestre === 'Année');
      
      const calculMoyenne = (bulletinsArray) => {
        if (bulletinsArray.length === 0) return null;
        const somme = bulletinsArray.reduce((acc, b) => acc + (b.moyenneMatiere || 0), 0);
        return (somme / bulletinsArray.length).toFixed(2);
      };
      
      moyennesParCours[c] = {
        moyenneS1: calculMoyenne(s1),
        moyenneS2: calculMoyenne(s2),
        moyenneAnnee: calculMoyenne(annee),
        // ✅ Moyenne finale (S1 + S2) / 2 si les deux existent
        moyenneFinale: (s1.length > 0 && s2.length > 0) 
          ? ((parseFloat(calculMoyenne(s1)) + parseFloat(calculMoyenne(s2))) / 2).toFixed(2)
          : null
      };
    }
    
    res.json({ 
      bulletins, 
      moyennesParCours
    });
  } catch (err) {
    console.error('Erreur récupération bulletins étudiant:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get3166 = function({ app, authAdmin, Bulletin }){
app.get('/api/bulletins/cours/:cours', authAdmin, async (req, res) => {
  try {
    const { cours } = req.params;
    const { semestre, anneeScolaire } = req.query;

    const bulletins = await Bulletin.find({
      cours,
      ...(semestre && { semestre }),
      ...(anneeScolaire && { anneeScolaire })
    })
      .populate('etudiant', 'nomComplet')
      .populate('professeur', 'nom matiere')
      .sort({ 'etudiant.nomComplet': 1, matiere: 1 });

    // ✅ Grouper par étudiant avec TOUTES ses matières
    const parEtudiant = {};
    
    bulletins.forEach(b => {
      const etudiantId = b.etudiant._id.toString();
      
      if (!parEtudiant[etudiantId]) {
        parEtudiant[etudiantId] = {
          etudiant: b.etudiant,
          matieresS1: [],
          matieresS2: [],
          matieresAnnee: [],
          moyenneS1: 0,
          moyenneS2: 0,
          moyenneAnnee: 0,
          moyenneFinale: 0,
          admis: false
        };
      }
      
      const matiereData = {
        matiere: b.matiere,
        professeur: b.professeur.nom,
        noteCC: b.noteControleContinu,
        noteExamen: b.noteExamen,
        moyenne: b.moyenneMatiere,
        remarque: b.remarque,
        absences: b.nombreAbsences
      };
      
      // Séparer par semestre
      if (b.semestre === 'S1') {
        parEtudiant[etudiantId].matieresS1.push(matiereData);
      } else if (b.semestre === 'S2') {
        parEtudiant[etudiantId].matieresS2.push(matiereData);
      } else if (b.semestre === 'Année') {
        parEtudiant[etudiantId].matieresAnnee.push(matiereData);
      }
    });

    // ✅ Calculer les moyennes pour chaque étudiant
    Object.keys(parEtudiant).forEach(etudiantId => {
      const etudiant = parEtudiant[etudiantId];
      
      // Moyenne S1
      if (etudiant.matieresS1.length > 0) {
        const sommeS1 = etudiant.matieresS1.reduce((acc, m) => acc + parseFloat(m.moyenne || 0), 0);
        etudiant.moyenneS1 = (sommeS1 / etudiant.matieresS1.length).toFixed(2);
      }
      
      // Moyenne S2
      if (etudiant.matieresS2.length > 0) {
        const sommeS2 = etudiant.matieresS2.reduce((acc, m) => acc + parseFloat(m.moyenne || 0), 0);
        etudiant.moyenneS2 = (sommeS2 / etudiant.matieresS2.length).toFixed(2);
      }
      
      // Moyenne Année
      if (etudiant.matieresAnnee.length > 0) {
        const sommeAnnee = etudiant.matieresAnnee.reduce((acc, m) => acc + parseFloat(m.moyenne || 0), 0);
        etudiant.moyenneAnnee = (sommeAnnee / etudiant.matieresAnnee.length).toFixed(2);
      }
      
      // ✅ Moyenne FINALE (S1 + S2) / 2
      if (etudiant.moyenneS1 > 0 && etudiant.moyenneS2 > 0) {
        etudiant.moyenneFinale = ((parseFloat(etudiant.moyenneS1) + parseFloat(etudiant.moyenneS2)) / 2).toFixed(2);
        etudiant.admis = parseFloat(etudiant.moyenneFinale) >= 10;
      }
    });

    res.json(Object.values(parEtudiant));
  } catch (err) {
    console.error('Erreur récupération bulletin cours:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put3258 = function({ app, authProfesseur, Bulletin }){
app.put('/api/bulletins/:id', authProfesseur, async (req, res) => {
  try {
    const { noteControleContinu, noteExamen, remarque, nombreAbsences } = req.body;

    const bulletin = await Bulletin.findById(req.params.id);

    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    if (bulletin.professeur.toString() !== req.professeurId) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    if (noteControleContinu !== undefined) bulletin.noteControleContinu = noteControleContinu;
    if (noteExamen !== undefined) bulletin.noteExamen = noteExamen;
    if (remarque !== undefined) bulletin.remarque = remarque;
    if (nombreAbsences !== undefined) bulletin.nombreAbsences = nombreAbsences;

    await bulletin.save();

    const bulletinUpdated = await Bulletin.findById(bulletin._id)
      .populate('etudiant', 'nomComplet email')
      .populate('professeur', 'nom matiere');

    res.json(bulletinUpdated);
  } catch (err) {
    console.error('Erreur mise à jour bulletin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.delete3291 = function({ app, Bulletin, jwt }){
app.delete('/api/bulletins/:id', async (req, res) => {
  try {
    const bulletin = await Bulletin.findById(req.params.id);

    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    // Vérifier si c'est un admin ou le professeur propriétaire
    const token = req.headers.authorization?.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    if (decoded.role !== 'admin' && bulletin.professeur.toString() !== decoded.id) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    await Bulletin.findByIdAndDelete(req.params.id);

    res.json({ message: 'Bulletin supprimé avec succès' });
  } catch (err) {
    console.error('Erreur suppression bulletin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get3369 = function({ app, authAdmin, Bulletin }){
app.get('/api/bulletins/stats', authAdmin, async (req, res) => {
  try {
    const totalBulletins = await Bulletin.countDocuments();
    
    const bulletinsParCours = await Bulletin.aggregate([
      {
        $group: {
          _id: '$cours',
          count: { $sum: 1 },
          moyenneGenerale: { $avg: '$moyenneMatiere' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const bulletinsParMatiere = await Bulletin.aggregate([
      {
        $group: {
          _id: '$matiere',
          count: { $sum: 1 },
          moyenneGenerale: { $avg: '$moyenneMatiere' }
        }
      },
      { $sort: { moyenneGenerale: -1 } }
    ]);

    res.json({
      total: totalBulletins,
      parCours: bulletinsParCours,
      parMatiere: bulletinsParMatiere
    });
  } catch (err) {
    console.error('Erreur statistiques:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get5905 = function({ app, authProfesseur, Bulletin }){
app.get('/api/bulletins/:id', authProfesseur, async (req, res) => {
  try {
    const bulletin = await Bulletin.findById(req.params.id)
      .populate('etudiant', 'nomDeFamille prenom nomComplet email')
      .populate('professeur', 'nom prenom email');

    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    // Vérifier que le professeur est bien celui qui a créé le bulletin
    if (bulletin.professeur._id.toString() !== req.professeurId) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    res.json(bulletin);
  } catch (err) {
    console.error('Erreur récupération bulletin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.put5928 = function({ app, authProfesseur, Bulletin }){
app.put('/api/bulletins/:id', authProfesseur, async (req, res) => {
  try {
    const { noteFinale, remarque, semestre } = req.body;

    const bulletin = await Bulletin.findById(req.params.id);

    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    // Vérifier que le professeur est bien celui qui a créé le bulletin
    if (bulletin.professeur.toString() !== req.professeurId) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    // Mettre à jour les champs
    if (noteFinale !== undefined) {
      if (noteFinale < 0 || noteFinale > 20) {
        return res.status(400).json({ message: 'La note doit être entre 0 et 20' });
      }
      bulletin.noteFinale = noteFinale;
    }
    
    if (remarque !== undefined) bulletin.remarque = remarque;
    if (semestre) bulletin.semestre = semestre;

    await bulletin.save();

    const bulletinUpdated = await Bulletin.findById(bulletin._id)
      .populate('etudiant', 'nomDeFamille prenom nomComplet email')
      .populate('professeur', 'nom prenom email');

    res.json(bulletinUpdated);
  } catch (err) {
    console.error('Erreur mise à jour bulletin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.delete5968 = function({ app, authProfesseur, Bulletin }){
app.delete('/api/bulletins/:id', authProfesseur, async (req, res) => {
  try {
    const bulletin = await Bulletin.findById(req.params.id);

    if (!bulletin) {
      return res.status(404).json({ message: 'Bulletin non trouvé' });
    }

    // Vérifier que le professeur est bien celui qui a créé le bulletin
    if (bulletin.professeur.toString() !== req.professeurId) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    await Bulletin.findByIdAndDelete(req.params.id);

    res.json({ message: 'Bulletin supprimé avec succès' });
  } catch (err) {
    console.error('Erreur suppression bulletin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6038 = function({ app, authAdmin, Bulletin }){
app.get('/api/bulletins', authAdmin, async (req, res) => {
  try {
    const bulletins = await Bulletin.find()
      .populate('etudiant', 'nomDeFamille prenom nomComplet email cours')
      .populate('professeur', 'nom nomComplet email matiere')  // ✅ Ajout de 'matiere'
      .sort({ createdAt: -1 });

    res.json(bulletins);
  } catch (err) {
    console.error('Erreur récupération bulletins admin:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6053 = function({ app, authAdmin, Bulletin }){
app.get('/api/bulletins/stats', authAdmin, async (req, res) => {
  try {
    const totalBulletins = await Bulletin.countDocuments();
    const bulletinsParSemestre = await Bulletin.aggregate([
      {
        $group: {
          _id: '$semestre',
          count: { $sum: 1 },
          moyenneGenerale: { $avg: '$noteFinale' }
        }
      }
    ]);

    res.json({
      total: totalBulletins,
      parSemestre: bulletinsParSemestre
    });
  } catch (err) {
    console.error('Erreur statistiques:', err);
    res.status(500).json({ error: err.message });
  }
});
}
