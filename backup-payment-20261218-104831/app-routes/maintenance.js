
exports.get1337 = function({ app }){
app.get('/api/maintenance', (req, res) => {
  res.json({
    status: global.maintenanceMode || false,
    remainingTime: global.maintenanceTimer || null
  });
});
}

exports.post1344 = function({ app, startMaintenanceTimer }){
app.post('/api/maintenance/stop', (req, res) => {
  try {
    const { duration } = req.body;
    
    if (!duration || duration < 1 || duration > 1440) {
      return res.status(400).json({ message: 'Durée invalide (1-1440 minutes)' });
    }

    console.log(`🔴 Maintenance activée - ${duration} minute(s)`);

    global.maintenanceMode = true;
    global.maintenanceStartTime = Date.now();
    global.maintenanceDuration = duration * 60 * 1000;
    global.maintenanceTimer = duration;

    startMaintenanceTimer(duration);

    res.json({
      message: `✅ Maintenance activée pour ${duration} minute(s)`,
      status: 'OFF',
      remainingTime: duration
    });

  } catch (err) {
    res.status(500).json({ message: 'Erreur', error: err.message });
  }
});
}

exports.post1372 = function({ app }){
app.post('/api/maintenance/resume', (req, res) => {
  try {
    console.log('🟢 Projet relancé');

    global.maintenanceMode = false;
    global.maintenanceTimer = null;
    global.maintenanceStartTime = null;
    global.maintenanceDuration = null;

    if (global.maintenanceInterval) {
      clearInterval(global.maintenanceInterval);
      global.maintenanceInterval = null;
    }

    res.json({
      message: '✅ Projet relancé avec succès',
      status: 'ON',
      remainingTime: null
    });

  } catch (err) {
    res.status(500).json({ message: 'Erreur', error: err.message });
  }
});
}
