// models/SuiviRetard.js
// Un document par (étudiant + année scolaire).
// Le NOMBRE de retards est calculé depuis Presence (jamais stocké ici).
// Ici on stocke seulement les ACTIONS disciplinaires prises par l'administration.
const mongoose = require('mongoose');

const actionSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['renvoi_eleve', 'avertissement', 'convocation_parents', 'autre'],
    required: true
  },
  numeroRetard: { type: Number, default: 0 }, // nb de retards au moment de l'action
  note: { type: String, default: '', trim: true },
  date: { type: Date, default: Date.now },
  parNom: { type: String, default: '' },
  parRole: { type: String, default: '' }
}, { _id: true });

const suiviRetardSchema = new mongoose.Schema({
  etudiant: { type: mongoose.Schema.Types.ObjectId, ref: 'Etudiant', required: true },
  anneeScolaire: { type: String, required: true },   // ex: "2026/2027"
  traiteJusqua: { type: Number, default: 0 },        // nb de retards déjà "couverts" par une action
  actions: [actionSchema]
}, { timestamps: true });

suiviRetardSchema.index({ etudiant: 1, anneeScolaire: 1 }, { unique: true });

module.exports = mongoose.model('SuiviRetard', suiviRetardSchema);