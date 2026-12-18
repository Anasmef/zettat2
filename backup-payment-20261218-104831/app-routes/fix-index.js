
exports.get3315 = function({ app, mongoose }){
app.get('/api/fix-index', async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const bulletins = db.collection('bulletins');
    
    await bulletins.dropIndex('etudiant_1_cours_1_semestre_1');
    await bulletins.createIndex(
      { etudiant: 1, cours: 1, matiere: 1, semestre: 1, anneeScolaire: 1 },
      { unique: true }
    );
    
    res.json({ message: 'Index corrigé!' });
  } catch (error) {
    res.json({ error: error.message });
  }
});
}
