
exports.get13971 = function({ app, authAdmin, NumeroBloque }){
app.get('/api/numeros-bloques', authAdmin, async (req, res) => {
  try {
    const liste = await NumeroBloque.find({ bloqueJusqua: { $gt: new Date() } }).sort({ bloqueJusqua: -1 });
    res.json(liste);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.delete13981 = function({ app, authAdmin, whatsappService, NumeroBloque }){
app.delete('/api/numeros-bloques/:tel', authAdmin, async (req, res) => {
  try {
    const norm = whatsappService.normalizePhone(req.params.tel);
    const r = await NumeroBloque.debloquer(norm);
    res.json({ success: true, telephone: norm, supprime: r.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
}
