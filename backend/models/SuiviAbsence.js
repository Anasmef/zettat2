// models/SuiviAbsence.js
// Un document par (étudiant + jour d'absence) une fois que l'administration l'a traité.
// Tant qu'il n'existe PAS de document (ou statut = a_traiter) => le nom reste coloré.
const mongoose = require('mongoose');

const suiviAbsenceSchema = new mongoose.Schema({
  etudiant: { type: mongoose.Schema.Types.ObjectId, ref: 'Etudiant', required: true },
  dateAbsence: { type: String, required: true }, // "YYYY-MM-DD" (fuseau Maroc)
  statut: {
    type: String,
    enum: ['a_traiter', 'certificat_medical', 'engagement_signe', 'autre'],
    default: 'a_traiter'
  },
  note: { type: String, default: '', trim: true },
  traiteParNom: { type: String, default: '' },
  traiteParRole: { type: String, default: '' },
  traiteLe: { type: Date, default: null }
}, { timestamps: true });

suiviAbsenceSchema.index({ etudiant: 1, dateAbsence: 1 }, { unique: true });

module.exports = mongoose.model('SuiviAbsence', suiviAbsenceSchema);