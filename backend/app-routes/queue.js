
exports.get13936 = function({ app, authAdmin, notificationQueue }){
app.get('/api/queue/status', authAdmin, async (req, res) => {
  try {
    res.json(await notificationQueue.getStatsDB());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
}

exports.post13945 = function({ app, authAdmin, notificationQueue }){
app.post('/api/queue/reprendre', authAdmin, async (req, res) => {
  try {
    const resultat = await notificationQueue.reprendre();
    res.json({ success: true, ...resultat, etat: notificationQueue.getStats() });
  } catch (err) {
    console.error('Erreur reprise queue:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});
}
