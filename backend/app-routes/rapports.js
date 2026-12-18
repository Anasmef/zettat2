
exports.get6223 = function({ app, authProfesseur, Professeur, Rapport, path, __dirname, fs, printer }){
app.get('/api/rapports/professeur/rapports/:id/pdf', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    const rapport = await Rapport.findById(req.params.id)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire image');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    if (rapport.professeur._id.toString() !== req.professeurId.toString()) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    let logoBase64 = null;
    let photoBase64 = null;

    const logoPath = path.join(__dirname, '..', 'frontend', 'public', 'images', 'logo-ecole.jpg');
    if (fs.existsSync(logoPath)) {
      logoBase64 = 'data:image/jpeg;base64,' + fs.readFileSync(logoPath).toString('base64');
    }

    if (rapport.etudiant && rapport.etudiant.image) {
      const photoPath = path.join(__dirname, '..', 'frontend', 'public', rapport.etudiant.image);
      if (fs.existsSync(photoPath)) {
        const ext = path.extname(photoPath).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
        photoBase64 = `data:${mime};base64,` + fs.readFileSync(photoPath).toString('base64');
      }
    }

    // ✅ SYMBOLES UNIVERSELS - Compatible avec toutes les polices
    const natureProbleme = rapport.natureProbleme || [];
    const mesurePrise = rapport.mesurePrise || [];

    // Problèmes - Vérification exacte avec symboles [X] et [ ]
    const prob1 = natureProbleme.includes('Devoirs non faits') ? '[X]' : '[ ]';
    const prob2 = natureProbleme.includes('Indiscipline en classe') ? '[X]' : '[ ]';
    const prob3 = natureProbleme.includes('Bavardage excessif') ? '[X]' : '[ ]';
    const prob4 = natureProbleme.includes("Refus d'obéir") || natureProbleme.includes("Refus d'obeir") ? '[X]' : '[ ]';
    const prob5 = natureProbleme.includes('Violence verbale / physique') || natureProbleme.includes('Violence verbale/physique') ? '[X]' : '[ ]';
    const prob6 = natureProbleme.includes('Retard ou absence répétée') || natureProbleme.includes('Retard ou absence repetee') ? '[X]' : '[ ]';
    const prob7 = natureProbleme.includes('Autre') ? '[X]' : '[ ]';

    // Mesures - Vérification exacte avec symboles [X] et [ ]
    const mes1 = mesurePrise.includes('Observation / remarque orale') || mesurePrise.includes('Observation/remarque orale') ? '[X]' : '[ ]';
    const mes2 = mesurePrise.includes('Avertissement écrit') || mesurePrise.includes('Avertissement ecrit') ? '[X]' : '[ ]';
    const mes3 = mesurePrise.includes('Élève exclu temporairement du cours') || mesurePrise.includes('Eleve exclu temporairement du cours') || mesurePrise.includes('Élève exclu temporairement') ? '[X]' : '[ ]';
    const mes4 = mesurePrise.includes('Communication avec les parents') || mesurePrise.includes('Communication avec parents') ? '[X]' : '[ ]';
    const mes5 = mesurePrise.includes('Autre') ? '[X]' : '[ ]';

    console.log('=== VÉRIFICATION CHECKBOXES (Professeur) ===');
    console.log('prob1 (Devoirs):', prob1);
    console.log('prob7 (Autre):', prob7);
    console.log('mes2 (Avertissement):', mes2);
    console.log('==========================================');

    const docDefinition = {
      pageSize: 'A4',
      pageMargins: [30, 25, 30, 25],
      defaultStyle: { font: 'Amiri', fontSize: 10 },
      content: [
        // EN-TÊTE
        {
          columns: [
            logoBase64 ? { image: logoBase64, width: 75, height: 75 } : { text: '', width: 75 },
            {
              stack: [
                { text: 'Rapport d\'observation', fontSize: 16, bold: true, alignment: 'center', margin: [0, 12, 0, 3] },
                { text: 'Comportement des élèves', fontSize: 11, alignment: 'center' }
              ],
              width: '*'
            },
            photoBase64 ? { image: photoBase64, width: 55, height: 70 } : { text: '', width: 55 }
          ],
          margin: [0, 0, 0, 15]
        },

        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 535, y2: 0, lineWidth: 0.5, lineColor: '#666' }], margin: [0, 0, 0, 12] },

        {
          columns: [
            { text: [{ text: 'Année scolaire : ', bold: true }, rapport.anneeScolaire || '2025/2026'], width: '50%' },
            { text: [{ text: 'Niveau/Classe : ', bold: true }, rapport.niveau || '...........'], width: '50%' }
          ], margin: [0, 0, 0, 8]
        },
        {
          columns: [
            { text: [{ text: 'Élève : ', bold: true }, rapport.etudiant?.nomComplet || ''], width: '50%' },
            { text: [{ text: 'Date : ', bold: true }, new Date(rapport.date).toLocaleDateString('fr-FR')], width: '50%' }
          ], margin: [0, 0, 0, 8]
        },
        { text: [{ text: 'Professeur : ', bold: true }, `${rapport.professeur?.prenom || ''} ${rapport.professeur?.nom || ''}`], margin: [0, 0, 0, 15] },

        // NATURE PROBLÈME
        { text: 'Nature du problème observé :', bold: true, fontSize: 11, margin: [0, 0, 0, 8] },
        {
          columns: [
            { stack: [
              { text: prob1 + ' Devoirs non faits', margin: [8, 0, 0, 4] },
              { text: prob2 + ' Indiscipline en classe', margin: [8, 0, 0, 4] },
              { text: prob3 + ' Bavardage excessif', margin: [8, 0, 0, 4] },
              { text: prob4 + ' Refus d\'obéir', margin: [8, 0, 0, 4] }
            ], width: '50%' },
            { stack: [
              { text: prob5 + ' Violence verbale/physique', margin: [8, 0, 0, 4] },
              { text: prob6 + ' Retard/absence répétée', margin: [8, 0, 0, 4] },
              { text: prob7 + ' Autre' + (rapport.autreProbleme ? ': ' + rapport.autreProbleme : ''), margin: [8, 0, 0, 4] }
            ], width: '50%' }
          ], margin: [0, 0, 0, 12]
        },

        // DESCRIPTION
        { text: "Description de l'incident :", bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
        {
          table: { widths: ['*'], heights: [55], body: [[{ text: rapport.descriptionIncident || '', fontSize: 9, margin: [5, 5, 5, 5] }]] },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 12]
        },

        // MESURES
        { text: 'Mesure prise par le professeur :', bold: true, fontSize: 11, margin: [0, 0, 0, 8] },
        {
          columns: [
            { stack: [
              { text: mes1 + ' Observation/remarque orale', margin: [8, 0, 0, 4] },
              { text: mes2 + ' Avertissement écrit', margin: [8, 0, 0, 4] },
              { text: mes3 + ' Élève exclu temporairement', margin: [8, 0, 0, 4] }
            ], width: '50%' },
            { stack: [
              { text: mes4 + ' Communication avec parents', margin: [8, 0, 0, 4] },
              { text: mes5 + ' Autre' + (rapport.autreMesure ? ': ' + rapport.autreMesure : ''), margin: [8, 0, 0, 4] }
            ], width: '50%' }
          ], margin: [0, 0, 0, 12]
        },

        // OBSERVATIONS
        { text: 'Observation du professeur :', bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
        {
          table: { widths: ['*'], heights: [45], body: [[{ text: rapport.observationProfesseur || '', fontSize: 9, margin: [5, 5, 5, 5] }]] },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 20]
        },

        // SIGNATURES
        {
          columns: [
            { stack: [{ text: 'Signature du professeur :', bold: true }, { text: '\n.....................................' }], width: '50%' },
            { stack: [
              { text: 'Visa de la direction :', bold: true, alignment: 'right' },
              { text: rapport.visaDirection ? '\nApposé le ' + new Date(rapport.dateVisa).toLocaleDateString('fr-FR') : '\n.....................................', alignment: 'right' }
            ], width: '50%' }
          ]
        }
      ]
    };

    const pdfDoc = printer.createPdfKitDocument(docDefinition);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=rapport_' + rapport._id + '.pdf');
    pdfDoc.pipe(res);
    pdfDoc.end();

  } catch (err) {
    console.error('Erreur PDF:', err);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});
}

exports.post6400 = function({ app, authAdmin, Rapport, path, __dirname, fs, printer }){
app.post('/api/rapports/admin/rapports/:id/generate-pdf', authAdmin, async (req, res) => {
  try {
    const rapport = await Rapport.findById(req.params.id)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire image');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    let logoBase64 = null;
    let photoBase64 = null;

    const logoPath = path.join(__dirname, '..', 'frontend', 'public', 'images', 'logo-ecole.jpg');
    if (fs.existsSync(logoPath)) {
      logoBase64 = 'data:image/jpeg;base64,' + fs.readFileSync(logoPath).toString('base64');
    }

    if (rapport.etudiant && rapport.etudiant.image) {
      const photoPath = path.join(__dirname, '..', 'frontend', 'public', rapport.etudiant.image);
      if (fs.existsSync(photoPath)) {
        const ext = path.extname(photoPath).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
        photoBase64 = `data:${mime};base64,` + fs.readFileSync(photoPath).toString('base64');
      }
    }

    const nomProf = rapport.professeur ? (rapport.professeur.prenom || '') + ' ' + (rapport.professeur.nom || '') : 'Non renseigné';

    // ✅ SYMBOLES UNIVERSELS - Compatible avec toutes les polices
    const natureProbleme = rapport.natureProbleme || [];
    const mesurePrise = rapport.mesurePrise || [];

    // Problèmes - Vérification exacte avec symboles [X] et [ ]
    const prob1 = natureProbleme.includes('Devoirs non faits') ? '[X]' : '[ ]';
    const prob2 = natureProbleme.includes('Indiscipline en classe') ? '[X]' : '[ ]';
    const prob3 = natureProbleme.includes('Bavardage excessif') ? '[X]' : '[ ]';
    const prob4 = natureProbleme.includes("Refus d'obéir") || natureProbleme.includes("Refus d'obeir") ? '[X]' : '[ ]';
    const prob5 = natureProbleme.includes('Violence verbale / physique') || natureProbleme.includes('Violence verbale/physique') ? '[X]' : '[ ]';
    const prob6 = natureProbleme.includes('Retard ou absence répétée') || natureProbleme.includes('Retard ou absence repetee') ? '[X]' : '[ ]';
    const prob7 = natureProbleme.includes('Autre') ? '[X]' : '[ ]';

    // Mesures - Vérification exacte avec symboles [X] et [ ]
    const mes1 = mesurePrise.includes('Observation / remarque orale') || mesurePrise.includes('Observation/remarque orale') ? '[X]' : '[ ]';
    const mes2 = mesurePrise.includes('Avertissement écrit') || mesurePrise.includes('Avertissement ecrit') ? '[X]' : '[ ]';
    const mes3 = mesurePrise.includes('Élève exclu temporairement du cours') || mesurePrise.includes('Eleve exclu temporairement du cours') || mesurePrise.includes('Élève exclu temporairement') ? '[X]' : '[ ]';
    const mes4 = mesurePrise.includes('Communication avec les parents') || mesurePrise.includes('Communication avec parents') ? '[X]' : '[ ]';
    const mes5 = mesurePrise.includes('Autre') ? '[X]' : '[ ]';

    console.log('=== VÉRIFICATION CHECKBOXES (Admin) ===');
    console.log('prob1 (Devoirs non faits):', prob1);
    console.log('prob7 (Autre):', prob7);
    console.log('mes2 (Avertissement écrit):', mes2);
    console.log('=======================================');

    const docDefinition = {
      pageSize: 'A4',
      pageMargins: [30, 25, 30, 25],
      defaultStyle: { font: 'Amiri', fontSize: 10 },
      content: [
        // EN-TÊTE
        {
          columns: [
            logoBase64 ? { image: logoBase64, width: 75, height: 75 } : { text: '', width: 75 },
            {
              stack: [
                { text: 'Rapport d\'observation', fontSize: 16, bold: true, alignment: 'center', margin: [0, 12, 0, 3] },
                { text: 'Comportement des élèves', fontSize: 11, alignment: 'center' }
              ],
              width: '*'
            },
            photoBase64 ? { image: photoBase64, width: 55, height: 70 } : { text: '', width: 55 }
          ],
          margin: [0, 0, 0, 15]
        },

        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 535, y2: 0, lineWidth: 0.5, lineColor: '#666' }], margin: [0, 0, 0, 12] },

        {
          columns: [
            { text: [{ text: 'Année scolaire : ', bold: true }, rapport.anneeScolaire || '2025/2026'], width: '50%' },
            { text: [{ text: 'Niveau/Classe : ', bold: true }, rapport.niveau || '...........'], width: '50%' }
          ], margin: [0, 0, 0, 8]
        },
        {
          columns: [
            { text: [{ text: 'Élève : ', bold: true }, rapport.etudiant?.nomComplet || ''], width: '50%' },
            { text: [{ text: 'Date : ', bold: true }, new Date(rapport.date).toLocaleDateString('fr-FR')], width: '50%' }
          ], margin: [0, 0, 0, 8]
        },
        { text: [{ text: 'Professeur : ', bold: true }, nomProf.trim()], margin: [0, 0, 0, 15] },

        // NATURE PROBLÈME
        { text: 'Nature du problème observé :', bold: true, fontSize: 11, margin: [0, 0, 0, 8] },
        {
          columns: [
            { stack: [
              { text: prob1 + ' Devoirs non faits', margin: [8, 0, 0, 4] },
              { text: prob2 + ' Indiscipline en classe', margin: [8, 0, 0, 4] },
              { text: prob3 + ' Bavardage excessif', margin: [8, 0, 0, 4] },
              { text: prob4 + ' Refus d\'obéir', margin: [8, 0, 0, 4] }
            ], width: '50%' },
            { stack: [
              { text: prob5 + ' Violence verbale/physique', margin: [8, 0, 0, 4] },
              { text: prob6 + ' Retard/absence répétée', margin: [8, 0, 0, 4] },
              { text: prob7 + ' Autre' + (rapport.autreProbleme ? ': ' + rapport.autreProbleme : ''), margin: [8, 0, 0, 4] }
            ], width: '50%' }
          ], margin: [0, 0, 0, 12]
        },

        // DESCRIPTION
        { text: "Description de l'incident :", bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
        {
          table: { widths: ['*'], heights: [55], body: [[{ text: rapport.descriptionIncident || '', fontSize: 9, margin: [5, 5, 5, 5] }]] },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 12]
        },

        // MESURES
        { text: 'Mesure prise par le professeur :', bold: true, fontSize: 11, margin: [0, 0, 0, 8] },
        {
          columns: [
            { stack: [
              { text: mes1 + ' Observation/remarque orale', margin: [8, 0, 0, 4] },
              { text: mes2 + ' Avertissement écrit', margin: [8, 0, 0, 4] },
              { text: mes3 + ' Élève exclu temporairement', margin: [8, 0, 0, 4] }
            ], width: '50%' },
            { stack: [
              { text: mes4 + ' Communication avec parents', margin: [8, 0, 0, 4] },
              { text: mes5 + ' Autre' + (rapport.autreMesure ? ': ' + rapport.autreMesure : ''), margin: [8, 0, 0, 4] }
            ], width: '50%' }
          ], margin: [0, 0, 0, 12]
        },

        // OBSERVATIONS
        { text: 'Observation du professeur :', bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
        {
          table: { widths: ['*'], heights: [45], body: [[{ text: rapport.observationProfesseur || '', fontSize: 9, margin: [5, 5, 5, 5] }]] },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 20]
        },

        // SIGNATURES
        {
          columns: [
            { stack: [{ text: 'Signature du professeur :', bold: true }, { text: '\n.....................................' }], width: '50%' },
            { stack: [
              { text: 'Visa de la direction :', bold: true, alignment: 'right' },
              { text: rapport.visaDirection ? '\nApposé le ' + new Date(rapport.dateVisa).toLocaleDateString('fr-FR') : '\n.....................................', alignment: 'right' }
            ], width: '50%' }
          ]
        }
      ]
    };

    const pdfDoc = printer.createPdfKitDocument(docDefinition);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=rapport_' + rapport._id + '.pdf');
    pdfDoc.pipe(res);
    pdfDoc.end();

  } catch (err) {
    console.error('Erreur PDF:', err);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});
}

exports.get6588 = function({ app, authProfesseur, Professeur, Cours }){
app.get('/api/rapports/professeur/mes-cours', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    const cours = await Cours.find({ professeur: professeur.nom });
    res.json(cours);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6603 = function({ app, authProfesseur, Professeur, Etudiant }){
app.get('/api/rapports/professeur/etudiants/:cours', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    const coursNom = req.params.cours;
    
    // Vérifier que le professeur enseigne ce cours
    if (!professeur.cours.includes(coursNom)) {
      return res.status(403).json({ message: 'Accès non autorisé à ce cours' });
    }

    const etudiants = await Etudiant.find({ 
      cours: coursNom,
      actif: true 
    }).select('nomComplet email niveau anneeScolaire');

    res.json(etudiants);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.post6629 = function({ app, authProfesseur, Professeur, Etudiant, Rapport }){
app.post('/api/rapports/professeur/rapports', authProfesseur, async (req, res) => {
  try {
    const professeur = await Professeur.findById(req.professeurId);
    if (!professeur) {
      return res.status(404).json({ message: 'Professeur non trouvé' });
    }

    const {
      etudiant,
      cours,
      natureProbleme,
      autreProbleme,
      descriptionIncident,
      mesurePrise,
      autreMesure,
      observationProfesseur
    } = req.body;

    // Vérifier que l'étudiant existe
    const etudiantDoc = await Etudiant.findById(etudiant);
    if (!etudiantDoc) {
      return res.status(404).json({ message: 'Étudiant non trouvé' });
    }

    // Vérifier que le professeur enseigne ce cours
    if (!professeur.cours.includes(cours)) {
      return res.status(403).json({ message: 'Vous n\'enseignez pas ce cours' });
    }

    // Créer le rapport
    const nouveauRapport = new Rapport({
      professeur: professeur._id,
      etudiant: etudiantDoc._id,
      cours,
      anneeScolaire: etudiantDoc.anneeScolaire,
      niveau: etudiantDoc.niveau,
      natureProbleme,
      autreProbleme: natureProbleme.includes('Autre') ? autreProbleme : '',
      descriptionIncident,
      mesurePrise,
      autreMesure: mesurePrise.includes('Autre') ? autreMesure : '',
      observationProfesseur
    });

    await nouveauRapport.save();

    res.status(201).json({ 
      message: 'Rapport créé avec succès',
      rapport: nouveauRapport
    });
  } catch (err) {
    console.error('Erreur création rapport:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6686 = function({ app, authProfesseur, Rapport }){
app.get('/api/rapports/professeur/mes-rapports', authProfesseur, async (req, res) => {
  try {
    const rapports = await Rapport.find({ professeur: req.professeurId })
      .populate('etudiant', 'nomComplet email')
      .sort({ date: -1 });

    res.json(rapports);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6701 = function({ app, authAdmin, Rapport }){
app.get('/api/rapports/admin/rapports', authAdmin, async (req, res) => {
  try {
    const { statut, cours, dateDebut, dateFin } = req.query;
    
    let query = {};
    
    if (statut) {
      query.statut = statut;
    }
    
    if (cours) {
      query.cours = cours;
    }
    
    if (dateDebut || dateFin) {
      query.date = {};
      if (dateDebut) query.date.$gte = new Date(dateDebut);
      if (dateFin) query.date.$lte = new Date(dateFin);
    }

    const rapports = await Rapport.find(query)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire telephonePere telephoneMere') // ✅ Ajout ici
      .sort({ date: -1 });

    res.json(rapports);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6733 = function({ app, authAdmin, Rapport }){
app.get('/api/rapports/admin/rapports/:id', authAdmin, async (req, res) => {
  try {
    const rapport = await Rapport.findById(req.params.id)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    res.json(rapport);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.put6750 = function({ app, authAdmin, Rapport }){
app.put('/api/rapports/admin/rapports/:id/visa', authAdmin, async (req, res) => {
  try {
    const { visaDirection } = req.body;

    const rapport = await Rapport.findByIdAndUpdate(
      req.params.id,
      {
        visaDirection,
        dateVisa: visaDirection ? new Date() : null,
        statut: visaDirection ? 'traite' : 'en_attente'
      },
      { new: true }
    ).populate('professeur', 'nom prenom email')
     .populate('etudiant', 'nomComplet email niveau anneeScolaire');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    res.json({ 
      message: 'Visa mis à jour avec succès',
      rapport
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.put6779 = function({ app, authAdmin, Rapport }){
app.put('/api/rapports/admin/rapports/:id/statut', authAdmin, async (req, res) => {
  try {
    const { statut } = req.body;

    if (!['en_attente', 'traite', 'archive'].includes(statut)) {
      return res.status(400).json({ message: 'Statut invalide' });
    }

    const rapport = await Rapport.findByIdAndUpdate(
      req.params.id,
      { statut },
      { new: true }
    ).populate('professeur', 'nom prenom email')
     .populate('etudiant', 'nomComplet email niveau anneeScolaire');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    res.json({ 
      message: 'Statut mis à jour avec succès',
      rapport
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.delete6808 = function({ app, authAdmin, Rapport }){
app.delete('/api/rapports/admin/rapports/:id', authAdmin, async (req, res) => {
  try {
    const rapport = await Rapport.findByIdAndDelete(req.params.id);

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    res.json({ message: 'Rapport supprimé avec succès' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get6823 = function({ app, authAdmin, Rapport }){
app.get('/api/rapports/admin/rapports/stats/general', authAdmin, async (req, res) => {
  try {
    const total = await Rapport.countDocuments();
    const enAttente = await Rapport.countDocuments({ statut: 'en_attente' });
    const traites = await Rapport.countDocuments({ statut: 'traite' });
    const archives = await Rapport.countDocuments({ statut: 'archive' });

    // Rapports par nature de problème
    const parNature = await Rapport.aggregate([
      { $unwind: '$natureProbleme' },
      { $group: { _id: '$natureProbleme', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    // Rapports par cours
    const parCours = await Rapport.aggregate([
      { $group: { _id: '$cours', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    res.json({
      total,
      parStatut: { enAttente, traites, archives },
      parNature,
      parCours
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.get13872 = function({ app, authAdminOrInscripteurOrPaiementManager, Rapport }){
app.get('/api/rapports/staff/rapports', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { statut, cours, dateDebut, dateFin } = req.query;
    
    let query = {};
    
    if (statut) {
      query.statut = statut;
    }
    
    if (cours) {
      query.cours = cours;
    }
    
    if (dateDebut || dateFin) {
      query.date = {};
      if (dateDebut) query.date.$gte = new Date(dateDebut);
      if (dateFin) query.date.$lte = new Date(dateFin);
    }

    const rapports = await Rapport.find(query)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire telephonePere telephoneMere')
      .sort({ date: -1 });

    res.json(rapports);
  } catch (err) {
    console.error('Erreur récupération rapports staff:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.get13905 = function({ app, authAdminOrInscripteurOrPaiementManager, Rapport }){
app.get('/api/rapports/staff/rapports/:id', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const rapport = await Rapport.findById(req.params.id)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire telephonePere telephoneMere');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    res.json(rapport);
  } catch (err) {
    console.error('Erreur récupération rapport staff:', err);
    res.status(500).json({ error: err.message });
  }
});
}

exports.post13992 = function({ app, authAdminOrInscripteurOrPaiementManager, Rapport, path, __dirname, fs, printer }){
app.post('/api/rapports/staff/rapports/:id/generate-pdf', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const rapport = await Rapport.findById(req.params.id)
      .populate('professeur', 'nom prenom email')
      .populate('etudiant', 'nomComplet email niveau anneeScolaire image');

    if (!rapport) {
      return res.status(404).json({ message: 'Rapport non trouvé' });
    }

    let logoBase64 = null;
    let photoBase64 = null;

    const logoPath = path.join(__dirname, '..', 'frontend', 'public', 'images', 'logo-ecole.jpg');
    if (fs.existsSync(logoPath)) {
      logoBase64 = 'data:image/jpeg;base64,' + fs.readFileSync(logoPath).toString('base64');
    }

    if (rapport.etudiant && rapport.etudiant.image) {
      const photoPath = path.join(__dirname, '..', 'frontend', 'public', rapport.etudiant.image);
      if (fs.existsSync(photoPath)) {
        const ext = path.extname(photoPath).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
        photoBase64 = `data:${mime};base64,` + fs.readFileSync(photoPath).toString('base64');
      }
    }

    const nomProf = rapport.professeur ? (rapport.professeur.prenom || '') + ' ' + (rapport.professeur.nom || '') : 'Non renseigné';

    const natureProbleme = rapport.natureProbleme || [];
    const mesurePrise = rapport.mesurePrise || [];

    // Problèmes
    const prob1 = natureProbleme.includes('Devoirs non faits') ? '[X]' : '[ ]';
    const prob2 = natureProbleme.includes('Indiscipline en classe') ? '[X]' : '[ ]';
    const prob3 = natureProbleme.includes('Bavardage excessif') ? '[X]' : '[ ]';
    const prob4 = natureProbleme.includes("Refus d'obéir") || natureProbleme.includes("Refus d'obeir") ? '[X]' : '[ ]';
    const prob5 = natureProbleme.includes('Violence verbale / physique') || natureProbleme.includes('Violence verbale/physique') ? '[X]' : '[ ]';
    const prob6 = natureProbleme.includes('Retard ou absence répétée') || natureProbleme.includes('Retard ou absence repetee') ? '[X]' : '[ ]';
    const prob7 = natureProbleme.includes('Autre') ? '[X]' : '[ ]';

    // Mesures
    const mes1 = mesurePrise.includes('Observation / remarque orale') || mesurePrise.includes('Observation/remarque orale') ? '[X]' : '[ ]';
    const mes2 = mesurePrise.includes('Avertissement écrit') || mesurePrise.includes('Avertissement ecrit') ? '[X]' : '[ ]';
    const mes3 = mesurePrise.includes('Élève exclu temporairement du cours') || mesurePrise.includes('Eleve exclu temporairement du cours') || mesurePrise.includes('Élève exclu temporairement') ? '[X]' : '[ ]';
    const mes4 = mesurePrise.includes('Communication avec les parents') || mesurePrise.includes('Communication avec parents') ? '[X]' : '[ ]';
    const mes5 = mesurePrise.includes('Autre') ? '[X]' : '[ ]';

    const docDefinition = {
      pageSize: 'A4',
      pageMargins: [30, 25, 30, 25],
      defaultStyle: { font: 'Amiri', fontSize: 10 },
      content: [
        // EN-TÊTE
        {
          columns: [
            logoBase64 ? { image: logoBase64, width: 75, height: 75 } : { text: '', width: 75 },
            {
              stack: [
                { text: 'Rapport d\'observation', fontSize: 16, bold: true, alignment: 'center', margin: [0, 12, 0, 3] },
                { text: 'Comportement des élèves', fontSize: 11, alignment: 'center' }
              ],
              width: '*'
            },
            photoBase64 ? { image: photoBase64, width: 55, height: 70 } : { text: '', width: 55 }
          ],
          margin: [0, 0, 0, 15]
        },

        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 535, y2: 0, lineWidth: 0.5, lineColor: '#666' }], margin: [0, 0, 0, 12] },

        {
          columns: [
            { text: [{ text: 'Année scolaire : ', bold: true }, rapport.anneeScolaire || '2025/2026'], width: '50%' },
            { text: [{ text: 'Niveau/Classe : ', bold: true }, rapport.niveau || '...........'], width: '50%' }
          ], margin: [0, 0, 0, 8]
        },
        {
          columns: [
            { text: [{ text: 'Élève : ', bold: true }, rapport.etudiant?.nomComplet || ''], width: '50%' },
            { text: [{ text: 'Date : ', bold: true }, new Date(rapport.date).toLocaleDateString('fr-FR')], width: '50%' }
          ], margin: [0, 0, 0, 8]
        },
        { text: [{ text: 'Professeur : ', bold: true }, nomProf.trim()], margin: [0, 0, 0, 15] },

        // NATURE PROBLÈME
        { text: 'Nature du problème observé :', bold: true, fontSize: 11, margin: [0, 0, 0, 8] },
        {
          columns: [
            { stack: [
              { text: prob1 + ' Devoirs non faits', margin: [8, 0, 0, 4] },
              { text: prob2 + ' Indiscipline en classe', margin: [8, 0, 0, 4] },
              { text: prob3 + ' Bavardage excessif', margin: [8, 0, 0, 4] },
              { text: prob4 + ' Refus d\'obéir', margin: [8, 0, 0, 4] }
            ], width: '50%' },
            { stack: [
              { text: prob5 + ' Violence verbale/physique', margin: [8, 0, 0, 4] },
              { text: prob6 + ' Retard/absence répétée', margin: [8, 0, 0, 4] },
              { text: prob7 + ' Autre' + (rapport.autreProbleme ? ': ' + rapport.autreProbleme : ''), margin: [8, 0, 0, 4] }
            ], width: '50%' }
          ], margin: [0, 0, 0, 12]
        },

        // DESCRIPTION
        { text: "Description de l'incident :", bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
        {
          table: { widths: ['*'], heights: [55], body: [[{ text: rapport.descriptionIncident || '', fontSize: 9, margin: [5, 5, 5, 5] }]] },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 12]
        },

        // MESURES
        { text: 'Mesure prise par le professeur :', bold: true, fontSize: 11, margin: [0, 0, 0, 8] },
        {
          columns: [
            { stack: [
              { text: mes1 + ' Observation/remarque orale', margin: [8, 0, 0, 4] },
              { text: mes2 + ' Avertissement écrit', margin: [8, 0, 0, 4] },
              { text: mes3 + ' Élève exclu temporairement', margin: [8, 0, 0, 4] }
            ], width: '50%' },
            { stack: [
              { text: mes4 + ' Communication avec parents', margin: [8, 0, 0, 4] },
              { text: mes5 + ' Autre' + (rapport.autreMesure ? ': ' + rapport.autreMesure : ''), margin: [8, 0, 0, 4] }
            ], width: '50%' }
          ], margin: [0, 0, 0, 12]
        },

        // OBSERVATIONS
        { text: 'Observation du professeur :', bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
        {
          table: { widths: ['*'], heights: [45], body: [[{ text: rapport.observationProfesseur || '', fontSize: 9, margin: [5, 5, 5, 5] }]] },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 20]
        },

        // SIGNATURES
        {
          columns: [
            { stack: [{ text: 'Signature du professeur :', bold: true }, { text: '\n.....................................' }], width: '50%' },
            { stack: [
              { text: 'Visa de la direction :', bold: true, alignment: 'right' },
              { text: rapport.visaDirection ? '\nApposé le ' + new Date(rapport.dateVisa).toLocaleDateString('fr-FR') : '\n.....................................', alignment: 'right' }
            ], width: '50%' }
          ]
        }
      ]
    };

    const pdfDoc = printer.createPdfKitDocument(docDefinition);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=rapport_' + rapport._id + '.pdf');
    pdfDoc.pipe(res);
    pdfDoc.end();

  } catch (err) {
    console.error('Erreur PDF staff:', err);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});
}
