
exports.post3886 = function({ app, authAdminOrInscripteurOrPaiementManager, nodemailer }){
app.post('/api/admin/send-prof-individual-report', authAdminOrInscripteurOrPaiementManager, async (req, res) => {
  try {
    const { destinataire, rapport } = req.body;
    
    if (!destinataire || !rapport) {
      return res.status(400).json({ message: 'Destinataire et rapport requis' });
    }

    // Configuration du transporteur email (CORRIGÉ)
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
      }
    });

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb; border-bottom: 2px solid #3b82f6; padding-bottom: 10px;">
          📊 RAPPORT COMPLET ACTUALISÉ - ${rapport.professeur.nom}
        </h2>
        
        <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="color: #1e40af; margin-top: 0;">👨‍🏫 INFORMATIONS</h3>
          <ul style="list-style: none; padding: 0;">
            <li style="padding: 5px 0;"><strong>Nom:</strong> ${rapport.professeur.nom}</li>
            <li style="padding: 5px 0;"><strong>Email:</strong> ${rapport.professeur.email}</li>
            <li style="padding: 5px 0;"><strong>Matière:</strong> ${rapport.professeur.matiere}</li>
            <li style="padding: 5px 0;"><strong>Téléphone:</strong> ${rapport.professeur.telephone || 'N/A'}</li>
          </ul>
        </div>

        <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="color: #1e40af; margin-top: 0;">📈 STATISTIQUES ACTUALISÉES</h3>
          <ul style="list-style: none; padding: 0;">
            <li style="padding: 5px 0;"><strong>Total Retards:</strong> <span style="color: #dc2626;">${rapport.statistiques?.totalRetards || 0}</span></li>
            <li style="padding: 5px 0;"><strong>Total Absences:</strong> <span style="color: #dc2626;">${rapport.statistiques?.totalAbsences || 0}</span></li>
            <li style="padding: 5px 0;"><strong>Temps retard total:</strong> <span style="color: #f59e0b;">${rapport.statistiques?.tempsRetardTotal || 0} minutes</span></li>
            <li style="padding: 5px 0;"><strong>Absences justifiées:</strong> <span style="color: #10b981;">${rapport.statistiques?.absencesJustifiees || 0}</span></li>
          </ul>
        </div>

        <!-- TOUS LES RETARDS -->
        <div style="margin: 20px 0;">
          <h3 style="color: #1e40af;">⏰ TOUS LES RETARDS (${rapport.retards?.length || 0})</h3>
          ${rapport.retards && rapport.retards.length > 0 ? 
            rapport.retards.map((retard, index) => 
              `<div style="margin: 10px 0; padding: 15px; background: #fef2f2; border-left: 4px solid #dc2626; border-radius: 4px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                  <strong>📅 ${new Date(retard.date).toLocaleDateString('fr-FR')}</strong>
                  <span style="background: #dc2626; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px;">${retard.tempsRetard} minutes</span>
                </div>
                <div><strong>Cours:</strong> ${retard.cours || 'N/A'}</div>
                ${retard.remarque ? `<div><strong>Remarque:</strong> ${retard.remarque}</div>` : ''}
              </div>`
            ).join('') 
            : '<p style="color: #6b7280; font-style: italic;">Aucun retard enregistré</p>'
          }
        </div>

        <!-- TOUTES LES ABSENCES -->
        <div style="margin: 20px 0;">
          <h3 style="color: #1e40af;">❌ TOUTES LES ABSENCES (${rapport.absences?.length || 0})</h3>
          ${rapport.absences && rapport.absences.length > 0 ? 
            rapport.absences.map((absence, index) => 
              `<div style="margin: 10px 0; padding: 15px; background: ${absence.justifiee ? '#f0fdf4' : '#fef2f2'}; border-left: 4px solid ${absence.justifiee ? '#10b981' : '#dc2626'}; border-radius: 4px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                  <strong>📅 ${new Date(absence.date).toLocaleDateString('fr-FR')}</strong>
                  <span style="background: ${absence.justifiee ? '#10b981' : '#dc2626'}; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px;">${absence.justifiee ? 'JUSTIFIÉE' : 'NON JUSTIFIÉE'}</span>
                </div>
                <div><strong>Cours:</strong> ${absence.cours || 'N/A'}</div>
                ${absence.raisonJustification ? `<div><strong>Justification:</strong> ${absence.raisonJustification}</div>` : ''}
                ${absence.remarque ? `<div><strong>Remarque:</strong> ${absence.remarque}</div>` : ''}
              </div>`
            ).join('') 
            : '<p style="color: #6b7280; font-style: italic;">Aucune absence enregistrée</p>'
          }
        </div>

        <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; color: #6b7280; font-size: 14px;">
          Rapport complet généré le ${rapport.date} - Données actualisées en temps réel
        </div>
      </div>
    `;

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: destinataire,
      subject: `📊 Rapport Complet Actualisé - ${rapport.professeur.nom} - ${rapport.date}`,
      html: htmlContent
    };

    await transporter.sendMail(mailOptions);
    
    res.json({ message: 'Rapport complet envoyé avec succès par email' });
  } catch (err) {
    console.error('Erreur envoi email:', err);
    res.status(500).json({ message: 'Erreur lors de l\'envoi de l\'email: ' + err.message });
  }
});
}
