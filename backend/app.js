const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
require('dotenv').config();
const notificationQueue = require('./services/notificationQueue');
const NumeroBloque       = require('./models/NumeroBloque');
const DocumentEtudiant = require('./models/DocumentEtudiant');
const whatsappService   = require('./services/whatsappService');
const PointageProf = require('./models/PointageProf');
const Admin = require('./models/adminModel');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const Reclamation = require('./models/Reclamation'); // Ajuster le chemin selon votre structure
const QRCodeGen = require('qrcode');
const Parent = require('./models/Parent'); // ← AJOUTER CETTE LIGNE
const pdfMake = require('pdfmake');
const ListeNoire = require('./models/ListeNoire');
const Notification = require('./models/Notification');
const { v4: uuidv4 } = require('uuid');
const { Pointage, QRCode } = require('./models/Pointage'); // ou le bon chemin
const Rapport = require('./models/Rapport'); // 👈 importe ton modèle
const Payment = require('./models/Payment');

const jwt = require('jsonwebtoken');
const fs = require('fs');
const Actualite = require('./models/Actualite');
const authInscripteur = require('./middlewares/authInscripteur');
const Commercial = require('./models/commercialModel');
const Inscripteur = require('./models/inscripteurModel');
const authAdminOrInscripteurOrPaiementManager = require('./middlewares/authAdminOrInscripteurOrPaiementManager');
const Bulletin = require('./models/Bulletin'); // Ajustez le chemin selon votre structure
const { NotificationSupprimee, Configuration } = require('./models/notificationModel');
const authPaiementManager = require('./middlewares/authPaiementManager');
const authAdminOrPaiementManager = require('./middlewares/authAdminOrPaiementManager');
const { checkFieldPermissions } = require('./middlewares/checkFieldPermissions');
const ContactMessage = require('./models/contactModel');
const Activity = require('./models/Activity');

const Etudiant = require('./models/etudiantModel');
const multer = require('multer');
const path = require('path');
const uploadMessageFile = require('./middlewares/uploadMessageFile');
const Rappel = require('./models/RappelPaiement');
const Cours = require('./models/coursModel');
const Evenement = require('./models/evenementModel');
const Presence = require('./models/presenceModel');
const Professeur = require('./models/professeurModel'); // تأكد أنك أنشأت هذا الملف
const authAdmin = require('./middlewares/authAdmin');
const authProfesseur = require('./middlewares/authProfesseur');
const authEtudiant = require('./middlewares/authEtudiant');
const Document = require('./models/documentModel');
const Exercice = require('./models/exerciceModel');
const Paiement = require('./models/paiementModel'); // تأكد أنك قمت بإنشاء الملف
// Ajoutez cette ligne avec vos autres imports de modèles
const PaiementManager = require('./models/paiementManagerModel'); // Ajustez le chemin selon votre structure
const Message = require('./models/messageModel');
const Seance = require('./models/Seance');

const app = express();


// Middlewares
app.use(cors());

require('./diagnostic')(
  app,
  mongoose,
  authAdminOrInscripteurOrPaiementManager
);
app.use(express.json());
require('./badge')(app,mongoose,Etudiant,Payment,Paiement,authAdminOrInscripteurOrPaiementManager,authEtudiant);
app.use('/documents', express.static('documents'));
function genererLienLive(nomCours) {
  const dateStr = new Date().toISOString().split('T')[0]; // ex: 2025-07-07
  const nomSession = `Zettat_${nomCours}_${dateStr}`.replace(/\s+/g, '_');
  return `https://meet.jit.si/${nomSession}`;
}

// Connexion à MongoDB
mongoose.connect(process.env.MONGO_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
})
.then(() => {
  console.log('✅ Connexion à MongoDB réussie');
  require('./services/birthdayCron');
})
.catch((err) => console.error('❌ Erreur MongoDB:', err));


const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/'); // مجلد الصور
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});
// ============================================
// MIDDLEWARE D'AUTHENTIFICATION PARENT
// ============================================

// Middleware pour vérifier si c'est un parent authentifié
const authParent = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ message: 'Accès refusé. Token manquant.' });
    }

    const decoded = jwt.verify(token, 'jwt_secret_key');
    
    if (decoded.role !== 'parent') {
      return res.status(403).json({ message: 'Accès réservé aux parents.' });
    }

    const parent = await Parent.findById(decoded.id);
    
    if (!parent) {
      return res.status(404).json({ message: 'Parent non trouvé.' });
    }

    if (!parent.actif) {
      return res.status(403).json({ message: 'Votre compte est désactivé.' });
    }

    req.user = parent;
    req.userId = parent._id;
    next();
  } catch (err) {
    console.error('Erreur auth parent:', err);
    return res.status(401).json({ message: 'Token invalide.' });
  }
};

// Middleware pour admin OU parent
const authAdminOrParent = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ message: 'Accès refusé. Token manquant.' });
    }

    const decoded = jwt.verify(token, 'jwt_secret_key');
    
    if (decoded.role === 'admin') {
      const admin = await Admin.findById(decoded.id);
      if (!admin) {
        return res.status(404).json({ message: 'Admin non trouvé.' });
      }
      req.user = admin;
      req.userId = admin._id;
      req.role = 'admin';
    } else if (decoded.role === 'parent') {
      const parent = await Parent.findById(decoded.id);
      if (!parent) {
        return res.status(404).json({ message: 'Parent non trouvé.' });
      }
      if (!parent.actif) {
        return res.status(403).json({ message: 'Votre compte est désactivé.' });
      }
      req.user = parent;
      req.userId = parent._id;
      req.role = 'parent';
    } else {
      return res.status(403).json({ message: 'Accès refusé.' });
    }

    next();
  } catch (err) {
    console.error('Erreur auth admin ou parent:', err);
    return res.status(401).json({ message: 'Token invalide.' });
  }
};
const upload = multer({ storage: storage });
app.use('/uploads', express.static('uploads'));
require('./app-routes/evenements').get174({ app, Evenement });



const activeQRCodes = new Map();

// Fonction pour nettoyer les QR codes expirés
const cleanExpiredQRCodes = () => {
  const now = new Date();
  for (const [id, qrData] of activeQRCodes.entries()) {
    if (now > qrData.expiresAt) {
      activeQRCodes.delete(id);
    }
  }
};

// Nettoyer les QR codes expirés toutes les 5 minutes
setInterval(cleanExpiredQRCodes, 5 * 60 * 1000);
const genererToken = (admin) => {
    return jwt.sign({ id: admin._id }, 'jwt_secret_key', { expiresIn: '7d' });
};

// 📁 إعداد رفع الوثائق (PDF, Word)
const documentStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'documents/'); // مجلد الوثائق
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, file.fieldname + '-' + unique + ext);
  }
});

const documentUpload = multer({
  storage: documentStorage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['.pdf', '.doc', '.docx'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.includes(ext)) {
      return cb(new Error('Seuls les fichiers PDF et Word sont autorisés'));
    }
    cb(null, true);
  }
});
const exerciceUpload = multer({ storage: storage }); // utiliser نفس multer
const storageVieScolaire = multer.diskStorage({
  destination: function (req, file, cb) {
    const dir = path.join(__dirname, 'uploads/vieScolaire');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const uploadVieScolaire = multer({ storage: storageVieScolaire });

// ✅ Inscription Admin
require('./app-routes/admin-register').post246({ app, Admin, bcrypt, genererToken });


// 🟩 Route: POST /api/documents
// من قبل أستاذ أو مدير
require('./app-routes/documents').post267({ app, jwt, documentUpload, Document });

require('./app-routes/login').post299({ app, Admin, bcrypt, jwt, Parent, Inscripteur, PaiementManager, Professeur, Etudiant });
// ===== ROUTES BULLETINS AMÉLIORÉES =====

// ================================================
// ROUTES PUBLIQUES — à coller dans app.js
// après tes autres routes (app.post('/api/login'), etc.)
// ================================================

const PUBLIC_PASSWORD = 'etudiant2025-2026';

// Middleware de vérification mot de passe public
const verifyPublicPassword = (req, res, next) => {
  const password = req.headers['x-public-password'] || req.body?.password;
  if (password !== PUBLIC_PASSWORD) {
    return res.status(401).json({ message: 'Mot de passe incorrect' });
  }
  next();
};

// POST /api/public/login — vérifier le mot de passe
require('./app-routes/public').post615({ app, PUBLIC_PASSWORD });

// GET /api/public/dashboard — tous les comptes (admins, managers, profs)
require('./app-routes/public').get624({ app, verifyPublicPassword, Admin, Inscripteur, Professeur });

// PATCH /api/public/minutes/:role/:id — modifier les minutes d'accès
// role: admin | manager | professeur
require('./app-routes/public').patch672({ app, verifyPublicPassword, Admin, Inscripteur, Professeur });
// =====================================================================
//  BLOC À COLLER DANS app.js
//  Où ?  APRÈS la définition des routes existantes de présences
//        et AVANT app.listen(...) (et avant un éventuel handler 404).
//  Utilise ce qui existe déjà dans app.js :
//  express app, mongoose, Presence, Etudiant, notificationQueue,
//  authAdminOrInscripteurOrPaiementManager, normaliserPeriode
// =====================================================================

const SuiviRetard = require('./models/SuiviRetard');
const SuiviAbsence = require('./models/SuiviAbsence');

const TZ_SUIVI = 'Africa/Casablanca';

// ---------- Helpers ----------
const limiterRoles = (...roles) => (req, res, next) =>
  roles.includes(req.userRole) ? next() : res.status(403).json({ message: 'Accès refusé' });

// admin + inscripteur (suivi) | admin seulement (modification de statut)
const authSuiviStaff = [authAdminOrInscripteurOrPaiementManager, limiterRoles('admin', 'inscripteur')];
const authSuiviAdmin = [authAdminOrInscripteurOrPaiementManager, limiterRoles('admin')];

// "YYYY-MM-DD" en heure du Maroc
const jourMaroc = (d = new Date()) =>
  new Date(d).toLocaleDateString('en-CA', { timeZone: TZ_SUIVI });

// Année scolaire courante : du 1er septembre au 31 août
function anneeScolaireCourante() {
  const now = new Date();
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return { label: `${y}/${y + 1}`, debut: new Date(Date.UTC(y, 8, 1)) };
}

// Palier disciplinaire suggéré selon le cumul de retards
function suggestionRetard(n) {
  if (n >= 3) return { niveau: 3, type: 'convocation_parents', label: 'Convocation des parents' };
  if (n === 2) return { niveau: 2, type: 'avertissement', label: 'Avertissement' };
  if (n === 1) return { niveau: 1, type: 'renvoi_eleve', label: "Renvoi de l'élève" };
  return null;
}

// Cumul de retards = 1 retard par (jour + période). Pour compter CHAQUE séance en retard,
// supprime la ligne "periode: '$periode'" et remplace $max par $sum dans le 1er $group.
async function compterRetards({ etudiantIds = null, depuis }) {
  const match = { present: true, retardMinutes: { $gt: 0 }, dateSession: { $gte: depuis } };
  if (etudiantIds) match.etudiant = { $in: etudiantIds.map(id => new mongoose.Types.ObjectId(id)) };

  return Presence.aggregate([
    { $match: match },
    { $group: {
        _id: {
          etudiant: '$etudiant',
          jour: { $dateToString: { format: '%Y-%m-%d', date: '$dateSession', timezone: TZ_SUIVI } },
          periode: '$periode'
        },
        minutes: { $max: { $cond: ['$retardSansDuree', 0, '$retardMinutes'] } },
        dernier: { $max: '$dateSession' }
    } },
    { $group: {
        _id: '$_id.etudiant',
        total: { $sum: 1 },
        minutes: { $sum: '$minutes' },
        dernier: { $max: '$dernier' }
    } }
  ]);
}

const CHAMPS_ETUDIANT = 'nomComplet niveau cours telephoneEtudiant telephonePere telephoneMere image';

// =====================================================================
//  1) CHANGER LE STATUT D'UNE PRÉSENCE EN UN CLIC (admin)
//     PATCH /api/admin/presences/:id/statut
//     body: { statut: 'present' | 'retard' | 'absent', retardMinutes? (facultatif), remarque?, notifier? }
//     retard SANS retardMinutes => retard sans durée (retardSansDuree = true)
//     notifier=true  => envoie le message WhatsApp aux parents (comme l'ancienne route)
//     notifier=false => correction silencieuse (par défaut)
// =====================================================================
require('./app-routes/admin-presences').patch778({ app, authSuiviAdmin, Presence, normaliserPeriode, notificationQueue });

// =====================================================================
//  2) SUIVI CUMULATIF DES RETARDS
// =====================================================================

// Liste de tous les élèves ayant au moins 1 retard (année scolaire en cours)
// GET /api/retards/cumul?depuis=YYYY-MM-DD (optionnel)
require('./app-routes/retards').get858({ app, authSuiviStaff, anneeScolaireCourante, compterRetards, Etudiant, CHAMPS_ETUDIANT, SuiviRetard, suggestionRetard });

// Détail d'un élève : liste des retards + historique des actions
// GET /api/retards/etudiant/:id
require('./app-routes/retards').get906({ app, authSuiviStaff, mongoose, anneeScolaireCourante, Etudiant, CHAMPS_ETUDIANT, Presence, SuiviRetard, compterRetards, suggestionRetard });

// Enregistrer une action disciplinaire (couvre tous les retards actuels de l'élève)
// POST /api/retards/:etudiantId/action   body: { type, note }
require('./app-routes/retards').post943({ app, authSuiviStaff, mongoose, anneeScolaireCourante, compterRetards, SuiviRetard });

// =====================================================================
//  3) SUIVI DES ABSENTS (nom coloré tant que non traité)
// =====================================================================

// GET /api/absences/a-traiter?jours=30
// -> enAttente : absences des jours PASSÉS (hier et avant) non documentées
// -> traites   : absences déjà documentées dans la même période
require('./app-routes/absences').get993({ app, authSuiviStaff, jourMaroc, Presence, TZ_SUIVI, Etudiant, CHAMPS_ETUDIANT, SuiviAbsence });

// PUT /api/absences/traiter
// body: { etudiantId, dates: ['2026-11-28', ...]  (ou dateAbsence), statut, note }
// statut: 'certificat_medical' | 'engagement_signe' | 'autre' | 'a_traiter' (= annuler le traitement)
require('./app-routes/absences').put1063({ app, authSuiviStaff, mongoose, SuiviAbsence });
// GET /api/public/etudiants — liste des étudiants
require('./app-routes/public').get1107({ app, verifyPublicPassword, Etudiant });

// PATCH /api/public/etudiant/:id/classe — changer la classe d'un étudiant
require('./app-routes/public').patch1120({ app, verifyPublicPassword, Etudiant });

// GET /api/public/cours — liste de tous les cours
require('./app-routes/public').get1145({ app, verifyPublicPassword, mongoose });
require('./app-routes/etudiant').get1154({ app, authEtudiant, Etudiant, Paiement });

const axios = require('axios');
const qs = require('qs');
// Ajoutez cette fonction après la fonction genererLienLive
const envoyerWhatsApp = async (numeroTelephone, message) => {
  try {
    const data = qs.stringify({
      "token": "heovkzcdq0xxek2g", // Votre token UltraMsg
      "to": numeroTelephone,
      "body": message
    });

    const config = {
      method: 'post',
      url: 'https://api.ultramsg.com/instance144119/messages/chat',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: data
    };

    const response = await axios(config);
    console.log('Message WhatsApp envoyé:', response.data);
    return response.data;
  } catch (error) {
    console.error('Erreur envoi WhatsApp:', error);
    throw error;
  }
};

require('./app-routes/etudiants').get1268({ app, authProfesseur, Etudiant });

// 🔹 RÉCUPÉRER LES ÉTUDIANTS PAR NIVEAU
require('./app-routes/etudiants').get1278({ app, authProfesseur, Etudiant });

// ========== 🔓 CONFIGURATION CORS ==========
const corsOptions = {
  origin: [
    'http://localhost:3000',      // Pour développement local
    'http://localhost:5000',      // Pour développement local
    'https://kastler.ma',         // Ton domaine de production
    'https://www.kastler.ma',     // Avec www
  ],
  credentials: true,              // Autoriser les cookies
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

// ========== Middleware standard ==========
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ========== 🛑 MIDDLEWARE DE MAINTENANCE - À PLACER TOUT AU DÉBUT ==========
app.use((req, res, next) => {
  // Autoriser UNIQUEMENT les routes de maintenance
  if (req.path === '/api/maintenance' || 
      req.path === '/api/maintenance/stop' || 
      req.path === '/api/maintenance/resume' ||
      req.path === '/maintenance') {
    return next();
  }

  // Si maintenance active, bloquer TOUT LE MONDE
  if (global.maintenanceMode) {
    return res.status(503).json({
      message: '🔧 Le projet est en maintenance',
      remainingTime: global.maintenanceTimer,
      status: 'MAINTENANCE_MODE'
    });
  }

  next();
});

// ========== ROUTES DE MAINTENANCE ==========

require('./app-routes/maintenance').get1337({ app });

require('./app-routes/maintenance').post1344({ app, startMaintenanceTimer });

require('./app-routes/maintenance').post1372({ app });

function startMaintenanceTimer(durationMinutes) {
  if (global.maintenanceInterval) {
    clearInterval(global.maintenanceInterval);
  }

  let remainingSeconds = durationMinutes * 60;

  global.maintenanceInterval = setInterval(() => {
    remainingSeconds--;
    global.maintenanceTimer = Math.ceil(remainingSeconds / 60);

    console.log(`⏳ Maintenance: ${global.maintenanceTimer} minute(s) restante(s)`);

    if (remainingSeconds <= 0) {
      clearInterval(global.maintenanceInterval);
      global.maintenanceMode = false;
      global.maintenanceTimer = null;
      global.maintenanceInterval = null;
      console.log('✅ Maintenance terminée automatiquement');
    }
  }, 1000);
}

console.log('✅ Middleware Maintenance + CORS configuré');

// 🔹 RÉCUPÉRER LA MATIÈRE DU PROFESSEUR
require('./app-routes/professeur').get1423({ app, authProfesseur, Professeur });

// 🔹 CRÉER UN BULLETIN AVEC CONTRÔLES
require('./app-routes/bulletin').post1441({ app, authProfesseur, Etudiant, Bulletin });

// 🔹 METTRE À JOUR UNE NOTE DE CONTRÔLE
require('./app-routes/bulletin').put1482({ app, authProfesseur, Bulletin });

// 🔹 METTRE À JOUR LES ACTIVITÉS INTÉGRÉES
require('./app-routes/bulletin').put1509({ app, authProfesseur, Bulletin });

// 🔹 METTRE À JOUR ABSENCES ET OBSERVATIONS
require('./app-routes/bulletin').put1533({ app, authProfesseur, Bulletin });

// 🔹 SIGNER LE BULLETIN
require('./app-routes/bulletin').put1554({ app, authProfesseur, Bulletin });

// 🔹 RÉCUPÉRER LES BULLETINS DU PROF
require('./app-routes/bulletin').get1574({ app, authProfesseur, Bulletin });


// 🔹 RÉCUPÉRER TOUS LES BULLETINS (ADMIN)
require('./app-routes/bulletin').get1594({ app, authAdmin, Bulletin });
// ============================================
// DONNÉES D'ÉTUDIANTS PAR NIVEAU
// ============================================


const STUDENTS_BY_LEVEL = {
  '2BAC PC': [
    'K135476822', 'R135736628', 'R135737457', 'R135817065', 'R137720795',
    'R139820048', 'R139889649', 'R140136986', 'R140144382', 'R140181231',
    'R142159267', 'R142188558', 'R145167976', 'R145178715', 'R147143763',
    'R147167572', 'R147200224', 'R148153782', 'R149066790', 'R149132348',
    'R149157849', 'R130015444', 'R130016922', 'R130063653', 'R130118080',
    'R130156324', 'R130816791', 'R131206344', 'R131239442', 'R134737255',
    'R134751330', 'R134760106', 'R134774200', 'R134808807', 'R136776368',
    'R136840206', 'R141098202', 'R136866367', 'R137895387', 'R139267636',
    'R142181272', 'R140014621', 'R140153327', 'R142046628', 'R140188451',
    'R141162701', 'R135456628', 'R141183490', 'R145159652', 'R141188964',
    'R141191856', 'R142152624', 'R142189607', 'R142190061', 'R142199833',
    'R143137206', 'R143165119', 'R143178480', 'R143196528', 'R143204599',
    'R144167508', 'R144183192', 'R148158229', 'R145146029', 'R145147233',
    'R145167353', 'R149159662', 'R145196642', 'R130834299', 'R147159014',
    'R140183483', 'R147170127', 'P142153786', 'R147204814', 'R148142360',
    'R148152560', 'R148152582', 'R148155780', 'R148173083', 'R148183500',
    'R148183514', 'R149155463', 'R149159962', 'R149189279', 'R130879709',
    'R139714282', 'R141185298'
  ],
  '1BAC SC': [
    'R150051955', 'R152031782', 'R152069448', 'R157072724', 'R158048957',
    'R159066020', 'G145080378', 'F157013045', 'F256008069', 'F259148553',
    'K154028404', 'R142205247', 'R130068185', 'R131935842', 'R138814595',
    'R139770881', 'R140152536', 'R142205251', 'R143164837', 'R143138152',
    'R143165020', 'R150068870', 'R152041076', 'R152044793', 'R152054752',
    'R154031821', 'R155042569', 'R155057589', 'R156048992', 'R156060737',
    'R157032919', 'R157048168', 'R157059713', 'R158034740', 'R136774159',
    'R143181873', 'R150075258', 'R151052207', 'R151077006', 'R156026695',
    'R156048990', 'R157068916'
  ],
  'Tronc Commun': [
    'F160027986', 'F160091022', 'F160094068', 'F161089351', 'F161136202',
    'F162057400', 'F162096449', 'F162144477', 'F166060097', 'F167052050',
    'F168108397', 'F168114296', 'F169058677', 'F169058822', 'F169113409',
    'R150001407', 'R151001508', 'R152065244', 'R154065930', 'R157047364',
    'R161000580', 'F167096381', 'F162013783', 'F166143455', 'F160067133',
    'F162003259', 'F160137919', 'F161014504', 'F161052048', 'F161057420',
    'F161069402', 'F161096389', 'F168131439', 'F161136205', 'F162057121',
    'F162143456', 'F163130856', 'F164088809', 'F164111888', 'F164116285',
    'F164124297', 'F164124467', 'F164128191', 'F165060063', 'F165103078',
    'F165142584', 'F166069205', 'F166088647', 'F166089626', 'F167057474',
    'F168008324', 'F168117798', 'F168126502', 'F168143571', 'F169066533',
    'F169088887', 'R137910909', 'R141154946', 'R145178098', 'R148151228',
    'R148183240', 'R149171857', 'R153001495', 'R153052635', 'R156062232',
    'R156077254', 'R157001388', 'F164075587', 'F166103804', 'F167025648',
    'R134738509', 'R152034215', 'R154053779', 'R159029787'
  ],
  '1BAC Économie': [
    'R140198815', 'R152058317', 'R152060356', 'R152062737', 'R155052188',
    'R135213216', 'R152067414', 'R158057569', 'K154028396', 'R130056678',
    'R132788334', 'R133748545', 'R136770871', 'R138727201', 'R140136939',
    'R141158698', 'R141160271', 'R141194506', 'R142205396', 'R144168203',
    'R146194541', 'R147165840', 'R151062956', 'R152070417', 'R153042668',
    'R153052414', 'R154034265', 'R154071342', 'R155004371', 'R155041408',
    'R156023637', 'R156046475', 'R156073220', 'R158004727', 'R158047895',
    'R158074001', 'F226208237', 'R130902679', 'R139618241', 'R146167546',
    'R147171659', 'R150036616', 'R150068987', 'R151048439', 'R151062588',
    'R151077005', 'R152066213', 'R152076768', 'R154050720', 'R154050965',
    'R154069510', 'R156033271', 'R156073670', 'R157064922', 'R158054405'
  ],
  '2BAC Économie': [
    'R138830781', 'R149168220', 'R131834353', 'R136774226', 'R146199996',
    'R132889660', 'R147166727', 'C131000678', 'R131808065', 'R132799060',
    'R135788179', 'R140159227', 'R142173012', 'R143152647', 'R141152474',
    'R143159072', 'R144165828', 'R144198924', 'R145136333', 'R145155833',
    'R146132698', 'R145123979', 'R146159752', 'R144177241', 'R146159801',
    'R146194547', 'R147156297', 'R147183454', 'R147200011', 'R148152954',
    'R148159259', 'R148159377', 'R148166707', 'R149159702', 'R149204810',
    'R131796435', 'R131820040', 'R135814348', 'R138760069', 'R140159542',
    'R140191187', 'R140204813', 'R141191120', 'R144180337', 'R145166515',
    'R149133850', 'R149164500'
  ],
  '1AC': [
    'F179231483', 'F183140692', 'F188179185', 'F191200515', 'F192146607',
    'F193034370', 'F194074081', 'F194187556', 'F197147014', 'F197207359',
    'G173132630', 'F183135439', 'F192081378', 'F196076169', 'F177216618',
    'F174193270', 'F189145426', 'F195201784', 'F172193195', 'F175182907',
    'F192200384', 'F174209901', 'F189079050', 'F194017912', 'F190223635',
    'F194200390', 'F191017920', 'F195014746', 'F182121868', 'F160103871',
    'F193157609', 'F197193748', 'F196223406', 'F195216879', 'E195062776'
  ],
  '2AC': [
    'F178245100', 'F180169326', 'F181136734', 'F184158349', 'F185130487',
    'F187149942', 'F187173099', 'G141092871', 'F161136201', 'F170034840',
    'F166092115', 'F173194828', 'F174034864', 'F174178637', 'F187105932',
    'F177012233', 'F177184032', 'F178034731', 'F178224247', 'F180067245',
    'F180070827', 'F180123329', 'F180149473', 'F181147476', 'F182141242',
    'F182171714', 'F185205434', 'F186149657', 'R157003288', 'F179091599'
  ],
  '3AC': [
    'F160089046', 'F161143020', 'F163102966', 'F168086197', 'F171005418',
    'F172170728', 'F174089443', 'F175101585', 'F176224139', 'F177122713',
    'F177207521', 'F179180020', 'J170010868', 'R142197104', 'F160080107',
    'F163047989', 'F167079119', 'F170015400', 'F170035011', 'F170140168',
    'F170184458', 'F170222868', 'F170224157', 'F171057613', 'F171134500',
    'F163013806', 'F171196628', 'F171197696', 'F171234275', 'F172021788',
    'F172122689', 'F172122870', 'F172164080', 'R151028185', 'F172179964',
    'F169014174', 'F172181485', 'F172202344', 'F173151546', 'F174150715',
    'F175165901', 'F175165902', 'F176015866', 'F176181929', 'R155019556',
    'F177164005', 'F177166794', 'F178056331', 'F178195769', 'F178210312',
    'F179091763', 'R157045866', 'F179180183', 'F185000621', 'R158001472',
    'F250008075', 'R146194545', 'R151034739', 'R132760116'
  ]
};

// ============================================
// ROUTE POUR RÉCUPÉRER LES ÉTUDIANTS PAR NIVEAU
// ============================================

// Ajoute cette route dans app.js

require('./app-routes/etudiants').get1737({ app, authProfesseur, STUDENTS_BY_LEVEL, Etudiant });
// Route pour valider une réclamation et envoyer le WhatsApp
require('./app-routes/admin-reclamations').put1766({ app, authAdmin, Reclamation, envoyerWhatsApp });

// ✅ Route protégée : Dashboard admin
require('./app-routes/admin-dashboard').get1821({ app, authAdminOrInscripteurOrPaiementManager, Admin });


// ✅ Logout (le client supprime simplement le token)
require('./app-routes/admin-logout').post1832({ app });



// ✅ ROUTE PUBLIQUE pour QR Code (SANS authentification)
require('./app-routes/etudiants').get1839({ app, Etudiant });

console.log('✅ Route publique QR code ajoutée');

// 📌 Route pour récupérer les bulletins d'un enfant (Parent)
require('./app-routes/bulletins').get1872({ app, authParent, Parent, Bulletin });
// ===== ROUTE POST - CRÉATION D'UN ÉTUDIANT =====
require('./app-routes/etudiants').post1939({ app, authAdminOrInscripteurOrPaiementManager, upload, checkFieldPermissions, Etudiant, bcrypt });
// ===== ROUTE PUT - MODIFICATION D'UN ÉTUDIANT (COMPLÈTE AVEC CIN) =====
require('./app-routes/etudiants').put2289({ app, authAdminOrInscripteurOrPaiementManager, upload, checkFieldPermissions, Etudiant, bcrypt });
require('./app-routes/etudiants').patch2655({ app, authAdminOrPaiementManager, Etudiant });

// ========================================
// 4. ROUTE SPÉCIALE POUR RÉCUPÉRER ÉTUDIANTS
// ========================================



// ✅ 1. GÉNÉRER UN SEUL QR CODE PAR MOIS (valable 30 JOURS, réutilisable chaque jour)
require('./app-routes/admin-generate').post2705({ app, authAdminOrInscripteurOrPaiementManager, QRCode, uuidv4, QRCodeGen });

// ✅ 2. SCAN QR - ENTRÉE (même QR réutilisable chaque jour)
require('./app-routes/scan-qr').post2802({ app, authProfesseur, QRCode, Pointage });

// ✅ 3. SORTIE (bouton)
require('./app-routes/professeur').post2904({ app, authProfesseur, Pointage });
// ==========================================
// 📚 ROUTES BULLETINS - AVEC COURS ET MATIÈRES
// ==========================================

// 📌 Créer/Mettre à jour un bulletin (Professeur)





// 📌 Récupérer tous les bulletins (Admin) - Groupés par cours
require('./app-routes/bulletins').get2988({ app, authAdmin, Bulletin });

// 📌 Créer/Mettre à jour un bulletin (Professeur)
require('./app-routes/bulletins').post3003({ app, authProfesseur, Professeur, Etudiant, Bulletin });
// 📌 Récupérer tous les bulletins d'un professeur (SA MATIÈRE uniquement)
require('./app-routes/bulletins').get3090({ app, authProfesseur, Professeur, Bulletin });

// 📌 Récupérer le bulletin COMPLET d'un étudiant (toutes les matières)
require('./app-routes/bulletins').get3113({ app, authEtudiant, Bulletin });

// 📌 Récupérer le bulletin d'un cours complet (Admin) - TOUTES LES MATIÈRES
require('./app-routes/bulletins').get3166({ app, authAdmin, Bulletin });


// 📌 Mettre à jour un bulletin
require('./app-routes/bulletins').put3258({ app, authProfesseur, Bulletin });

// 📌 Supprimer un bulletin (Admin ou Professeur propriétaire)
require('./app-routes/bulletins').delete3291({ app, Bulletin, jwt });
require('./app-routes/fix-index').get3315({ app, mongoose });
// 📌 Récupérer les cours d'un professeur (où il enseigne)
require('./app-routes/professeur').get3332({ app, authProfesseur, Professeur, Cours });

// 📌 Récupérer les étudiants d'un cours spécifique
require('./app-routes/professeur').get3352({ app, authProfesseur, Etudiant });

// 📌 Récupérer les statistiques des bulletins (Admin)
require('./app-routes/bulletins').get3369({ app, authAdmin, Bulletin });
// ✅ 4. ROUTE - Statut du professeur aujourd'hui
require('./app-routes/professeur').get3406({ app, authProfesseur, Pointage });

// ✅ 5. ADMIN - Pointages avec statistiques
require('./app-routes/admin-pointages').get3449({ app, authAdminOrInscripteurOrPaiementManager, Pointage, Professeur });

// ✅ 6. ADMIN - QR Codes actifs (pour afficher dans l'interface)
require('./app-routes/admin-qr').get3511({ app, authAdminOrInscripteurOrPaiementManager, QRCode });

// ✅ 7. ADMIN - Supprimer un QR code
require('./app-routes/admin-qr').delete3544({ app, authAdminOrInscripteurOrPaiementManager, QRCode });






// ✅ ROUTE CORRECTE - Pointages sans paramètre (défaut aujourd'hui)
require('./app-routes/admin-pointages').get3582({ app, authAdmin, Pointage, Professeur });

// ✅ ROUTE CORRECTE - Pointages avec date spécifique
require('./app-routes/admin-pointages').get3670({ app, authAdmin, Pointage, Professeur });



require('./app-routes/cours').post3726({ app, authAdminOrInscripteurOrPaiementManager, Cours, Professeur });

require('./app-routes/etudiants').patch3764({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });

// ✅ Récupérer tous les professeurs avec leurs statistiques
require('./app-routes/admin-professeurs').get3780({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Ajouter un retard à un professeur (route spécifique admin)
require('./app-routes/admin-professeur').post3810({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Ajouter une absence à un professeur (route spécifique admin)
require('./app-routes/admin-professeur').post3849({ app, authAdminOrInscripteurOrPaiementManager, Professeur });


// Votre code complet corrigé :
require('./app-routes/admin-send').post3886({ app, authAdminOrInscripteurOrPaiementManager, nodemailer });

// ✅ Ajouter un retard à un professeur
require('./app-routes/professeurs').post3989({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Ajouter une absence à un professeur
require('./app-routes/professeurs').post4027({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Supprimer un retard spécifique
require('./app-routes/professeurs').delete4066({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Supprimer une absence spécifique
require('./app-routes/professeurs').delete4086({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Obtenir les statistiques globales
require('./app-routes/professeurs').get4106({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Envoyer les statistiques par email
require('./app-routes/professeurs').post4151({ app, authAdminOrInscripteurOrPaiementManager, Professeur, nodemailer });

// ✅ Filtrer les professeurs par type
require('./app-routes/professeurs').get4265({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Récupérer l'historique complet d'un professeur
require('./app-routes/professeurs').get4297({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Récupérer l'historique complet d'un professeur (route admin spécifique)
require('./app-routes/admin-professeur').get4324({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// ✅ Récupérer l'historique complet d'un professeur
require('./app-routes/professeurs').get4357({ app, authAdminOrInscripteurOrPaiementManager, Professeur });
// ✅ NOUVELLE VERSION - Soft Delete
require('./app-routes/etudiants').delete4383({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });// ✅ Exclure les étudiants hidden par défaut
require('./app-routes/etudiants').get4408({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });// ✅ Nouvelle route pour restaurer
require('./app-routes/etudiants').patch4426({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });
// ✅ Route pour obtenir les étudiants archivés
require('./app-routes/etudiants').get4449({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });

// ✅ Route pour restaurer un étudiant
require('./app-routes/etudiants').patch4471({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });

// ✅ Route pour suppression DÉFINITIVE
require('./app-routes/etudiants').delete4497({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });
// Créer une nouvelle réclamation
require('./app-routes/professeur').post4522({ app, authProfesseur, Etudiant, Professeur, Reclamation });

// Récupérer les réclamations d'un professeur
require('./app-routes/professeur').get4587({ app, authProfesseur, Etudiant, Reclamation });

// Récupérer une réclamation spécifique du professeur
require('./app-routes/professeur').get4654({ app, authProfesseur, Reclamation });

// Modifier une réclamation (seulement si pas encore traitée)
require('./app-routes/professeur').put4680({ app, authProfesseur, Reclamation });

// ==================== ROUTES ADMIN ====================

// Récupérer toutes les réclamations pour l'admin
require('./app-routes/admin-reclamations').get4727({ app, authAdmin, Professeur, Etudiant, Reclamation });

// Récupérer une réclamation spécifique pour l'admin
require('./app-routes/admin-reclamations').get4806({ app, authAdmin, Reclamation });

// Traiter une réclamation (changer le statut)
require('./app-routes/admin-reclamations').put4831({ app, authAdmin, Reclamation });

// Supprimer une réclamation (seulement admin)
require('./app-routes/admin-reclamations').delete4872({ app, authAdmin, Reclamation });

// Statistiques détaillées pour l'admin
require('./app-routes/admin-reclamations').get4893({ app, authAdmin, Reclamation });

require('./app-routes/professeur').get4943({ app, authProfesseur, Professeur, Etudiant });
// Route pour mettre à jour l'autorisation d'un étudiant
require('./app-routes/etudiants').put4966({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });










// ✅ Obtenir un seul étudiant
// Lister tous les étudiants (Admin OU Inscripteur)
require('./app-routes/etudiants').get5014({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });

// Route pour que les professeurs récupèrent leurs étudiants
require('./app-routes/professeur').get5029({ app, authProfesseur, Professeur, Etudiant });// Route pour que les professeurs récupèrent leurs étudiants

// Obtenir un étudiant spécifique (Admin OU Inscripteur)
require('./app-routes/etudiants').get5050({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });
require('./app-routes/evenements').post5065({ app, authAdminOrInscripteurOrPaiementManager, Evenement });
require('./app-routes/evenements').get5084({ app, authAdminOrInscripteurOrPaiementManager, Evenement });
// ✅ Route pour modifier un événement
require('./app-routes/evenements').put5093({ app, authAdminOrInscripteurOrPaiementManager, Evenement });

// ✅ Route pour supprimer un événement
require('./app-routes/evenements').delete5132({ app, authAdminOrInscripteurOrPaiementManager, Evenement });

// ✅ Route pour obtenir un seul événement (optionnel - pour les détails)
require('./app-routes/evenements').get5162({ app, authAdminOrInscripteurOrPaiementManager, Evenement });


require('./app-routes/professeur').get5182({ app, authProfesseur, Presence });
// ===== DANS VOTRE app.js =====
// Remplacez votre route GET /api/presences existante par celle-ci :

require('./app-routes/presences').get5189({ app, authAdminOrInscripteurOrPaiementManager, Presence });
// =====================================================================
//  BLOC À COLLER DANS app.js — APRÈS le bloc "app-bloc-suivi.js"
//  (il utilise ses helpers : authSuiviStaff, jourMaroc, anneeScolaireCourante,
//   suggestionRetard, compterRetards, CHAMPS_ETUDIANT, SuiviRetard, SuiviAbsence)
//  Et AVANT app.listen(...)
//
//  GET /api/suivi/jour?date=YYYY-MM-DD
//  -> absences + retards d'UNE journée, avec le cumul de retards de chaque élève
//  -> joursEnAttente : jours (30 derniers jours) qui ont encore des absences non validées
// =====================================================================
require('./app-routes/suivi').get5214({ app, authSuiviStaff, jourMaroc, Presence, anneeScolaireCourante, Etudiant, CHAMPS_ETUDIANT, SuiviAbsence, compterRetards, SuiviRetard, suggestionRetard });
// ===== NOUVELLE ROUTE POUR STATISTIQUES ÉTUDIANT =====
// Ajoutez cette nouvelle route dans app.js :

require('./app-routes/presences').get5361({ app, authAdminOrInscripteurOrPaiementManager, Presence });

// ===== NOUVELLE ROUTE POUR EXPORT OPTIMISÉ =====
// Ajoutez cette nouvelle route dans app.js :

require('./app-routes/presences').get5387({ app, authAdminOrInscripteurOrPaiementManager, Presence });
// middleware: authProfesseur يجب أن تتأكد أنك تستعمل
require('./app-routes/professeur').get5435({ app, authProfesseur, Professeur, Etudiant });
// ==================== ROUTES INSCRIPTEURS (Admin seulement) ====================

// CREATE - Créer un inscripteur
require('./app-routes/admin-inscripteurs').post5456({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Admin, bcrypt });

// READ - Lister tous les inscripteurs avec pagination
require('./app-routes/admin-inscripteurs').get5522({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur });

// READ - Obtenir un inscripteur spécifique
require('./app-routes/admin-inscripteurs').get5572({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur });

// UPDATE - Modifier un inscripteur
require('./app-routes/admin-inscripteurs').put5600({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Admin, bcrypt });

// PATCH - Activer/Désactiver un inscripteur
require('./app-routes/admin-inscripteurs').patch5697({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur });

// DELETE - Supprimer un inscripteur
require('./app-routes/admin-inscripteurs').delete5733({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Etudiant, Professeur });

// PATCH - Réinitialiser le mot de passe d'un inscripteur
require('./app-routes/admin-inscripteurs').patch5786({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, bcrypt });

// GET - Statistiques des inscripteurs (optionnel)
require('./app-routes/admin-inscripteurs').get5829({ app, authAdminOrInscripteurOrPaiementManager, Inscripteur, Etudiant, Professeur });

// 📁 routes/professeur.js أو ضمن app.js إذا كل شيء في ملف واحد
require('./app-routes/professeur').get5872({ app, authProfesseur, Presence });
require('./app-routes/professeur').get5883({ app, authProfesseur, Presence });
// ==================== BULLETINS ====================








// 📌 Récupérer un bulletin spécifique
require('./app-routes/bulletins').get5905({ app, authProfesseur, Bulletin });

// 📌 Mettre à jour un bulletin
require('./app-routes/bulletins').put5928({ app, authProfesseur, Bulletin });

// 📌 Supprimer un bulletin
require('./app-routes/bulletins').delete5968({ app, authProfesseur, Bulletin });

// 📌 Récupérer les cours d'un professeur
require('./app-routes/professeur').get5991({ app, authProfesseur, Professeur, Cours });

// 📌 Récupérer les étudiants d'un professeur
require('./app-routes/professeur').get6011({ app, authProfesseur, Professeur, Cours, Etudiant });

// 📌 Récupérer tous les bulletins (Admin)
require('./app-routes/bulletins').get6038({ app, authAdmin, Bulletin });

// 📌 Récupérer les statistiques des bulletins (Admin)
require('./app-routes/bulletins').get6053({ app, authAdmin, Bulletin });
// ✅ فقط الكورسات التي يدرسها هذا الأستاذ
require('./app-routes/professeur').get6076({ app, authProfesseur, Professeur, Cours });




require('./app-routes/debug').get6092({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, Presence });

// ✅ Route pour les statistiques du dashboard
require('./app-routes/dashboard').get6140({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, Cours, Paiement, Evenement, Presence });

const fonts = {
  Amiri: {
    normal: path.join(__dirname, 'fonts', 'Amiri-Regular.ttf'),
    bold: path.join(__dirname, 'fonts', 'Amiri-Bold.ttf'),
    italics: path.join(__dirname, 'fonts', 'Amiri-Regular.ttf'),
    bolditalics: path.join(__dirname, 'fonts', 'Amiri-Bold.ttf')
  }
};

const printer = new pdfMake(fonts);

// ============================================
// ROUTE PROFESSEUR - Générer PDF
// ============================================


// ============================================
// ROUTE PROFESSEUR - PDF UNE SEULE PAGE
// ============================================
require('./app-routes/rapports').get6223({ app, authProfesseur, Professeur, Rapport, path, __dirname, fs, printer });

// ============================================
// ROUTE ADMIN - PDF UNE SEULE PAGE
// ============================================
require('./app-routes/rapports').post6400({ app, authAdmin, Rapport, path, __dirname, fs, printer });
// ✅ Route pour marquer une notification comme lue (optionnel)
require('./app-routes/notifications').post6567({ app, authAdminOrInscripteurOrPaiementManager });
// 📄 Route: GET /api/documents
// مرئية للجميع
require('./app-routes/documents').get6574({ app, authEtudiant, Etudiant, Document });

// GET - Récupérer les cours du professeur
require('./app-routes/rapports').get6588({ app, authProfesseur, Professeur, Cours });

// GET - Récupérer les étudiants d'un cours spécifique
require('./app-routes/rapports').get6603({ app, authProfesseur, Professeur, Etudiant });

// POST - Créer un nouveau rapport
require('./app-routes/rapports').post6629({ app, authProfesseur, Professeur, Etudiant, Rapport });

// GET - Récupérer tous les rapports du professeur
require('./app-routes/rapports').get6686({ app, authProfesseur, Rapport });

// ===== ROUTES ADMIN - RAPPORTS =====

// GET - Récupérer tous les rapports
require('./app-routes/rapports').get6701({ app, authAdmin, Rapport });

// GET - Récupérer un rapport spécifique
require('./app-routes/rapports').get6733({ app, authAdmin, Rapport });

// PUT - Mettre à jour le visa de direction
require('./app-routes/rapports').put6750({ app, authAdmin, Rapport });

// PUT - Changer le statut d'un rapport
require('./app-routes/rapports').put6779({ app, authAdmin, Rapport });

// DELETE - Supprimer un rapport
require('./app-routes/rapports').delete6808({ app, authAdmin, Rapport });

// GET - Statistiques des rapports
require('./app-routes/rapports').get6823({ app, authAdmin, Rapport });

require('./app-routes/professeur').get6854({ app, authProfesseur, Document });
require('./app-routes/documents').delete6862({ app, authProfesseur, Document });



// ✅ BACKEND: Retourne les cours de l'étudiant + leurs professeurs
require('./app-routes/etudiant').get6903({ app, authEtudiant, Etudiant, Professeur });
// ✅ BACKEND: Envoi d'un exercice à un prof spécifique
require('./app-routes/etudiant').post6924({ app, authEtudiant, exerciceUpload, Professeur, Exercice });


// DELETE - Supprimer un exercice (par l'étudiant sous 24h)
require('./app-routes/etudiant').delete6974({ app, authEtudiant, Exercice, require });

// ✅ Route pour obtenir le nombre de notifications non lues
require('./app-routes/notifications').get7003({ app, authAdminOrInscripteurOrPaiementManager, Paiement, Presence, Evenement });
// ✅ Route pour supprimer une notification
require('./app-routes/notifications').delete7072({ app, authAdminOrInscripteurOrPaiementManager });

// ✅ Modifier la route GET notifications pour exclure les notifications supprimées

// 🔒 GET /api/professeur/exercices/:cours
require('./app-routes/professeur').get7110({ app, authProfesseur, Exercice });

// ✅ Route GET – Etudiant voir ses propres exercices
require('./app-routes/etudiant').get7127({ app, authEtudiant, Exercice });


// 🔒 PUT /api/professeur/exercices/:id/remarque
require('./app-routes/professeur').put7141({ app, authProfesseur, Exercice });


require('./app-routes/cours').delete7161({ app, authAdminOrInscripteurOrPaiementManager, Cours, Etudiant, Professeur });



// ✅ Route pour vider la liste des notifications supprimées (optionnel - pour admin)

require('./app-routes/contact').post7195({ app, ContactMessage });

// 🔐 Route protégée - vue admin
require('./app-routes/admin-contact').get7207({ app, authAdminOrPaiementManager, ContactMessage });
require('./app-routes/admin-contact').delete7221({ app, authAdminOrPaiementManager, ContactMessage });

// backend/app.js ou routes/admin.js



// 🔔 إشعارات الأستاذ - الأحداث القادمة فقط
require('./app-routes/professeur').get7242({ app, authProfesseur, Evenement });
// ============================================
// ROUTES PARENTS - CRUD ADMIN
// ============================================

// 📋 Récupérer tous les parents (Admin)
require('./app-routes/admin-parents').get7278({ app, authAdmin, Parent });

// 🔍 Récupérer un parent par ID (Admin)
require('./app-routes/admin-parents').get7294({ app, authAdmin, Parent });

// ➕ Créer un nouveau parent (Admin)
require('./app-routes/admin-parents').post7313({ app, authAdmin, Parent, Etudiant });

// ✏️ Modifier un parent (Admin)
require('./app-routes/admin-parents').put7368({ app, authAdmin, Parent, Etudiant });

// 🗑️ Supprimer un parent (Admin)
require('./app-routes/admin-parents').delete7427({ app, authAdmin, Parent });

// 🔄 Activer/Désactiver un parent (Admin)
require('./app-routes/admin-parents').patch7443({ app, authAdmin, Parent });// ============================================
// ROUTES ESPACE PARENT - CONSULTATION
// ============================================

// 👤 Profil du parent connecté
// Route pour récupérer le profil parent avec TOUTES les informations des enfants
require('./app-routes/parents').get7469({ app, authParent, Parent });
// Route pour récupérer l'emploi du temps d'un enfant spécifique
require('./app-routes/parents').get7489({ app, authParent, Parent, Etudiant, Seance });

// Route pour récupérer les séances de tous les enfants (optionnel)
require('./app-routes/parents').get7527({ app, authParent, Parent, Seance });
// 📊 Absences de tous les enfants du parent
require('./app-routes/parents').get7561({ app, authParent, Parent, Presence });
// Route pour récupérer les présences d'un enfant spécifique
require('./app-routes/parents').get7602({ app, authParent, Parent, Presence });

// Route pour récupérer les présences d'aujourd'hui
require('./app-routes/parents').get7642({ app, authParent, Parent, Presence });
// 📋 Rapports de tous les enfants du parent
require('./app-routes/parents').get7676({ app, authParent, Parent, Rapport });

// 📊 Statistiques d'un enfant spécifique
require('./app-routes/parents').get7718({ app, authParent, Parent, Presence, Rapport });

// 📅 Absences d'un enfant spécifique avec filtres
require('./app-routes/parents').get7778({ app, authParent, Parent, Presence });

// 📋 Rapports d'un enfant spécifique avec filtres
require('./app-routes/parents').get7815({ app, authParent, Parent, Rapport });
// ✅ Route pour obtenir la liste des notifications supprimées (debug)
require('./app-routes/notifications').get7852({ app, authAdminOrInscripteurOrPaiementManager });
// route: POST /api/professeurs
// accessible uniquement par Admin
// Route POST - Créer un professeur
require('./app-routes/professeurs').post7874({ app, authAdminOrInscripteurOrPaiementManager, upload, Professeur, bcrypt, Cours });

// Route PUT - Modifier un professeur
require('./app-routes/professeurs').put7967({ app, authAdminOrInscripteurOrPaiementManager, upload, Professeur, Cours, bcrypt });

require('./app-routes/seances').post8065({ app, authAdminOrInscripteurOrPaiementManager, Cours, Seance });

// Route pour modifier une séance - CORRIGÉE
require('./app-routes/seances').put8101({ app, authAdminOrInscripteurOrPaiementManager, Cours, Seance });


// Route pour récupérer toutes les séances (pour admin) - INCHANGÉE
require('./app-routes/seances').get8139({ app, authAdminOrInscripteurOrPaiementManager, Seance });

// Route pour récupérer les séances pour les étudiants - MODIFIÉE
require('./app-routes/seances').get8152({ app, authEtudiant, Etudiant, Seance });


// 📋 1. RÉCUPÉRER TOUS LES CAS DE LISTE NOIRE
require('./app-routes/liste-noire').get8170({ app, authAdmin, ListeNoire });

// 📌 2. RÉCUPÉRER UN CAS SPÉCIFIQUE
require('./app-routes/liste-noire').get8196({ app, authAdmin, ListeNoire });

// ➕ 3. AJOUTER UN ÉTUDIANT À LA LISTE NOIRE
require('./app-routes/liste-noire').post8216({ app, authAdmin, Etudiant, ListeNoire });

// ✏️ 4. MODIFIER UN CAS
require('./app-routes/liste-noire').put8294({ app, authAdmin, ListeNoire });


// ✅ 5. RÉSOUDRE UN CAS
require('./app-routes/liste-noire').patch8346({ app, authAdmin, ListeNoire });

// 📝 6. AJOUTER UNE OBSERVATION
require('./app-routes/liste-noire').post8373({ app, authAdmin, ListeNoire });

// 🗑️ 7. SUPPRIMER UN CAS (ARCHIVER)
require('./app-routes/liste-noire').delete8403({ app, authAdmin, ListeNoire });

// 📊 8. STATISTIQUES LISTE NOIRE
require('./app-routes/liste-noire').get8426({ app, authAdmin, ListeNoire });

// 🔍 9. VÉRIFIER SI UN ÉTUDIANT EST EN LISTE NOIRE
require('./app-routes/liste-noire').get8504({ app, authAdmin, ListeNoire });

console.log('✅ Routes Liste Noire ajoutées');


require('./app-routes/seances').get8525({ app, authProfesseur, Seance });
// route: POST /api/professeurs/login
require('./app-routes/professeurs').post8537({ app, Professeur, jwt });




// routes/professeurs.js
require('./app-routes/professeurs').patch8558({ app, authAdminOrInscripteurOrPaiementManager, Professeur });
require('./app-routes/etudiant').get8571({ app, authEtudiant, Etudiant });
// ============================================================
// ✅ ROUTES PRÉSENCES - adaptées à la nouvelle queue MongoDB
// Les changements sont marqués avec  🆕
// Il faut que ces imports existent déjà dans votre fichier :
//   const notificationQueue = require('./services/notificationQueue');
// ============================================================

// 🆕 Normalise la période pour la queue (matin / soir / '')
//    → évite qu'une valeur inattendue fasse planter la création de la notification
function normaliserPeriode(p) {
  const v = String(p || '').trim().toLowerCase();
  if (['matin', 'morning', 'am', 'صباح', 'الصباح'].includes(v)) return 'matin';
  if (['soir', 'evening', 'pm', 'مساء', 'المساء'].includes(v)) return 'soir';
  return '';
}

// 🆕 Estimation réaliste : 2 messages par élève, 10,7 s par message, 2 min de pause tous les 30 messages
function estimerEnvoi(nbNotifications) {
  const messages = Math.max(1, nbNotifications) * 2;
  const secondes = messages * 10.7 + Math.floor(messages / 30) * 120;
  return {
    texte: secondes < 90 ? `${Math.round(secondes)} secondes` : `${Math.round(secondes / 60)} minutes`,
    risqueExpiration: secondes > 60 * 60   // au-delà d'1 h, les derniers messages seront 'expiré'
  };
}

// ============================================================
// PUT : inchangé (ne crée aucune notification)
// ============================================================
require('./app-routes/presences').put8609({ app, authProfesseur, Presence });

// ============================================================
// POST : adapté
// ============================================================
require('./app-routes/presences').post8648({ app, authProfesseur, normaliserPeriode, Professeur, Etudiant, Presence, notificationQueue, estimerEnvoi });
// ========================================
// 📊 ROUTE POUR DÉBOGUER LA QUEUE
// ========================================
require('./app-routes/notifications').get8844({ app, authProfesseur, notificationQueue });

// ========================================
// 🗑️ ROUTE POUR NETTOYER LES ANCIENNES PRESENCES
// ========================================
require('./app-routes/presences').delete8863({ app, authProfesseur, Presence });
// Historique des notifications
require('./app-routes/notifications').get8884({ app, authProfesseur, Notification });

// Statistiques
require('./app-routes/notifications').get8905({ app, authProfesseur, Notification });

// Réessayer les échecs
require('./app-routes/notifications').post8911({ app, authProfesseur, Notification, notificationQueue, Etudiant });


// ========================================
// 📊 ROUTE POUR VOIR L'ÉTAT DE LA QUEUE
// ========================================
require('./app-routes/notifications').get8940({ app, authProfesseur, notificationQueue });

// ✅ 1️⃣ API pour récupérer SEULEMENT les PRÉSENCES (sans retards)
require('./app-routes/etudiant').get8949({ app, authEtudiant, Presence });

// ✅ 2️⃣ API pour récupérer SEULEMENT les ABSENCES
require('./app-routes/etudiant').get8963({ app, authEtudiant, Presence });

// ✅ 3️⃣ API pour récupérer SEULEMENT les RETARDS
require('./app-routes/etudiant').get8976({ app, authEtudiant, Presence });

// 🆕 API complète avec statistiques détaillées
require('./app-routes/etudiant').get8990({ app, authEtudiant, Presence });

// 🆕 API pour les professeurs - voir les retards par cours
require('./app-routes/professeur').get9026({ app, authProfesseur, Professeur, Presence });

// 🆕 API pour modifier une présence existante
require('./app-routes/presences').put9066({ app, authProfesseur, Presence, Professeur });
// Route DELETE pour supprimer une présence (Admin seulement)
require('./app-routes/presences').delete9106({ app, authAdminOrInscripteurOrPaiementManager, Presence });





require('./app-routes/admin-presences').put9127({ app, authAdminOrInscripteurOrPaiementManager, Presence, notificationQueue });
// 🆕 API pour obtenir un résumé des présences par cours
require('./app-routes/professeur').get9281({ app, authProfesseur, Professeur, Presence });

// 🆕 API pour marquer plusieurs présences en même temps
require('./app-routes/presences').post9342({ app, authProfesseur, Professeur, Presence });

// ✅ 💰 الدفعات
require('./app-routes/etudiant').get9393({ app, authEtudiant, Paiement });



require('./app-routes/professeurs').delete9404({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

require('./app-routes/presences').get9414({ app, authAdminOrInscripteurOrPaiementManager, Presence });
// Route publique pour afficher les infos d'un étudiant via QR code
require('./app-routes/etudiant').get9423({ app, Etudiant });
require('./app-routes/presences').get9439({ app, authAdminOrInscripteurOrPaiementManager, Presence });
// Routes minimales pour SuiviAssiduiteEtudiants.jsx
// À ajouter directement dans app.js

// ============================================
// ROUTES SUIVI ASSIDUITÉS
// ============================================

// GET tous les étudiants
require('./app-routes/suivi-assiduites').get9455({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });

// GET toutes les présences
require('./app-routes/suivi-assiduites').get9468({ app, authAdminOrInscripteurOrPaiementManager, Presence });

// GET tous les rapports
require('./app-routes/suivi-assiduites').get9481({ app, authAdminOrInscripteurOrPaiementManager, Rapport });

// GET présences d'un étudiant
require('./app-routes/suivi-assiduites').get9494({ app, authAdminOrInscripteurOrPaiementManager, Presence });

// GET rapports d'un étudiant
require('./app-routes/suivi-assiduites').get9504({ app, authAdminOrInscripteurOrPaiementManager, Rapport });

// ✅ Modifier un étudiant

// Route pour rechercher des étudiants
// Nouvelle route de recherche utilisant la logique existante
// Route de recherche simple qui évite les erreurs MongoDB
require('./app-routes/etudiants').get9521({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });

// Route pour l'historique d'un étudiant
require('./app-routes/presences').get9557({ app, authAdminOrInscripteurOrPaiementManager, Presence });
// Route pour obtenir tous les professeurs (pour la sélection)
require('./app-routes/professeurs').get9572({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// Route pour obtenir les étudiants d'un cours spécifique
require('./app-routes/etudiants').get9584({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });


// Route pour créer présence en tant qu'admin/inscripteur

require('./app-routes/presences').post9601({ app, authAdminOrInscripteurOrPaiementManager, Professeur, Presence });
// Lister les cours
// Récupérer un seul cours avec détails
// 📌 Route: GET /api/cours/:id
// ✅ Lister tous les cours (IMPORTANT!)
require('./app-routes/cours').get9678({ app, authAdminOrInscripteurOrPaiementManager, Cours });
// routes/professeur.js أو في ملف Express المناسب
require('./app-routes/admin-professeurs').get9687({ app, Professeur });

require('./app-routes/professeur').get9699({ app, authProfesseur, Professeur });

// ROUTE: Statut aujourd'hui - ÉGALEMENT ADAPTÉE
require('./app-routes/professeur').get9710({ app, authProfesseur, Pointage });




// 3. ADMIN - Voir tous les pointages du jour
require('./app-routes/admin-pointages').get9758({ app, authAdmin, Pointage, Professeur });

// 4. ADMIN - Voir les QR codes actifs
require('./app-routes/admin-qr').get9816({ app, authAdmin, QRCode });

// 5. ADMIN - Supprimer un QR code
require('./app-routes/admin-qr').delete9849({ app, authAdmin, QRCode });



require('./app-routes/cours').get9882({ app, authAdminOrInscripteurOrPaiementManager, Cours });
// Lister tous les professeurs (Admin OU Inscripteur)
require('./app-routes/professeurs').get9892({ app, authAdminOrInscripteurOrPaiementManager, Professeur });

// Obtenir un professeur spécifique (Admin OU Inscripteur)
require('./app-routes/professeurs').get9908({ app, authAdminOrInscripteurOrPaiementManager, Professeur });
// Dashboard inscripteur avec statistiques complètes
require('./app-routes/inscripteur').get9925({ app, authInscripteur, Inscripteur, Etudiant, Professeur, Cours });
// Enhanced API route with pagination
require('./app-routes/actualites').get9970({ app, Actualite });
// Route pour modifier uniquement les infos financières
require('./app-routes/etudiants').patch10013({ app, authAdminOrPaiementManager, Etudiant });
// Route pour récupérer étudiants avec filtrage selon le rôle
require('./app-routes/etudiants').get10043({ app, authAdminOrInscripteurOrPaiementManager, Etudiant });
require('./app-routes/actualites').post10064({ app, authAdminOrPaiementManager, upload, Actualite });
require('./app-routes/actualites').delete10087({ app, authAdminOrPaiementManager, Actualite });
// ✏️ تعديل actualité
require('./app-routes/actualites').put10099({ app, authAdminOrPaiementManager, upload, Actualite });

const mettreAJourStatutPaiement = async (etudiantId) => {
  const etudiant = await Etudiant.findById(etudiantId);
  if (!etudiant) return;

  const paiements = await Paiement.find({ etudiant: etudiantId });
  const totalPaye = paiements.reduce((acc, p) => acc + p.montant, 0);
  
  // Calculer montant après bourse
  const reduction = (etudiant.prixTotal * etudiant.pourcentageBourse) / 100;
  const montantAPayer = etudiant.prixTotal - reduction;
  
  // Auto marquer comme payé si complet
  if (totalPaye >= montantAPayer && montantAPayer > 0) {
    await Etudiant.findByIdAndUpdate(etudiantId, { paye: true });
  } else {
    await Etudiant.findByIdAndUpdate(etudiantId, { paye: false });
  }
};

// 2️⃣ REMPLACER votre route POST /api/paiements par ça :
require('./app-routes/paiements').post10151({ app, authAdminOrInscripteurOrPaiementManager, Paiement, mettreAJourStatutPaiement });
require('./app-routes/public').get10217({ app, Etudiant });
require('./app-routes/etudiant').put10233({ app, authEtudiant, Etudiant, bcrypt });
require('./app-routes/commerciaux').post10334({ app, authAdminOrInscripteurOrPaiementManager, Commercial });
require('./app-routes/professeur').put10344({ app, authProfesseur, Professeur, bcrypt });
// ✅ Lister tous les commerciaux
require('./app-routes/commerciaux').get10448({ app, authAdminOrInscripteurOrPaiementManager, Commercial });
require('./app-routes/messages').post10456({ app, authEtudiant, uploadMessageFile, Message });require('./app-routes/etudiant').get10490({ app, authEtudiant, Etudiant });require('./app-routes/etudiant').get10500({ app, authEtudiant, Etudiant, Professeur, Message });
require('./app-routes/paiements').get10534({ app, authAdminOrInscripteurOrPaiementManager, Paiement });
// Keep this version - it's more comprehensive
require('./app-routes/paiement-manager').get10543({ app, authAdminOrPaiementManager, Etudiant, Paiement });

// ✅ Lister les paiements
require('./app-routes/paiements').get10591({ app, authAdminOrInscripteurOrPaiementManager, Paiement });

require('./app-routes/paiements').get10603({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, Paiement });
// ✅ Route pour supprimer un message
require('./app-routes/messages').delete10719({ app, jwt, Message });


// Route pour supprimer une notification avec sauvegarde du contexte
require('./app-routes/notifications').delete10753({ app, authAdminOrInscripteurOrPaiementManager, NotificationSupprimee });

// Route pour restaurer les notifications supprimées
require('./app-routes/notifications').post10798({ app, authAdminOrInscripteurOrPaiementManager, NotificationSupprimee });

// Route pour configurer les seuils d'absence
require('./app-routes/notifications').post10817({ app, authAdminOrInscripteurOrPaiementManager, Configuration });

// Route de statistiques détaillées pour les absences
require('./app-routes/notifications').get10855({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, Presence });

// ✅ Route pour marquer un message comme lu
require('./app-routes/messages').patch10907({ app, jwt, Message });

// ✅ Route pour obtenir le nombre de messages non lus
require('./app-routes/messages').get10937({ app, jwt, Message });

// ✅ Route pour obtenir les messages non lus par expéditeur
require('./app-routes/messages').get10959({ app, jwt, Message, mongoose });
// Route pour récupérer les nouveaux étudiants (à ajouter dans votre app.js)
require('./app-routes/paiement-manager').get10996({ app, authAdminOrPaiementManager, Etudiant });
require('./app-routes/rappels').put11016({ app, Rappel });

require('./app-routes/rappels').post11030({ app, Rappel });
require('./app-routes/vie-scolaire').get11047({ app, Activity });

// GET une activité par ID
require('./app-routes/vie-scolaire').get11099({ app, mongoose, Activity });

// POST créer une nouvelle activité (admin uniquement)
require('./app-routes/vie-scolaire').post11129({ app, authAdminOrPaiementManager, uploadVieScolaire, Activity, fs });

require('./app-routes/vie-scolaire').put11209({ app, authAdminOrPaiementManager, uploadVieScolaire, mongoose, Activity, fs });

require('./app-routes/vie-scolaire').delete11309({ app, authAdminOrPaiementManager, mongoose, Activity, path, __dirname, fs });
// ============================================
// 1. OBTENIR TOUS LES ÉTUDIANTS AVEC PAIEMENTS MENSUELS
// ============================================
require('./app-routes/paiements-mensuels').get11354({ app, authInscripteur, Etudiant });

// ============================================
// 2. OBTENIR DÉTAILS COMPLETS D'UN ÉTUDIANT
// ============================================
require('./app-routes/paiements-mensuels').get11485({ app, authInscripteur, Etudiant, Payment });

// ============================================
// 3. AJOUTER UN PAIEMENT MENSUEL
// ============================================
require('./app-routes/paiements-mensuels').post11599({ app, authInscripteur, Etudiant, Payment });

// ============================================
// 4. METTRE À JOUR LA MENSUALITÉ D'UN ÉTUDIANT
// ============================================
require('./app-routes/paiements-mensuels').put11738({ app, authInscripteur, Etudiant, Payment });

// Dans app.js - MODIFIER CETTE ROUTE
// ============================================
// 5. GÉRER LES FRAIS D'INSCRIPTION
// ============================================
require('./app-routes/etudiants').put11807({ app, authInscripteur, Etudiant, Payment });
// ============================================
// 6. OBTENIR STATISTIQUES GLOBALES
// ============================================
require('./app-routes/paiements-mensuels').get11892({ app, authInscripteur, Etudiant, Payment });

// ============================================
// 7. SUPPRIMER UN PAIEMENT
// ============================================
require('./app-routes/paiements-mensuels').delete11962({ app, authInscripteur, Payment });

// ============================================
// 8. OBTENIR NOTIFICATIONS DE CHÈQUES
// ============================================
require('./app-routes/paiements-mensuels').get12003({ app, authInscripteur, Payment });

// ============================================
// 9. METTRE À JOUR STATUT D'UN CHÈQUE
// ============================================
require('./app-routes/paiements-mensuels').patch12045({ app, authInscripteur, Payment });
// ⚠️ Ne pas oublier en haut de app.js (si pas deja fait) :
// const DocumentEtudiant = require('./models/DocumentEtudiant');

// ✅ Route pour récupérer la fiche de santé d'un étudiant (auto-remplie si elle n'existe pas encore)
// ✅ Route pour récupérer la fiche de santé d'un étudiant (auto-remplie si elle n'existe pas encore)
require('./app-routes/etudiants').get12095({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant });

// ✅ Route pour créer ou mettre à jour la fiche de santé (upsert + historique automatique)
require('./app-routes/etudiants').put12168({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant });

// ✅ Route pour consulter l'historique des versions de la fiche santé
require('./app-routes/etudiants').get12224({ app, authAdminOrInscripteurOrPaiementManager, DocumentEtudiant });
// ✅ Route pour récupérer l'engagement au règlement intérieur d'un étudiant
require('./app-routes/etudiants').get12241({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant });

// ✅ Route pour créer ou mettre à jour l'engagement au règlement intérieur (upsert + historique)
require('./app-routes/etudiants').put12289({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, DocumentEtudiant });

// ✅ Route pour consulter l'historique des versions du règlement intérieur
require('./app-routes/etudiants').get12342({ app, authAdminOrInscripteurOrPaiementManager, DocumentEtudiant });
// ⚠️ Ne pas oublier en haut de app.js :
// const PointageProf = require('./models/PointageProf');

// ✅ Durée minimale entre deux scans du même professeur
const COOLDOWN_POINTAGE_MS = 30 * 60 * 1000; // 30 minutes
// ✅ Route SCAN - appelée à chaque scan du badge (rapide, idempotente)
require('./app-routes/pointage-profs').post12364({ app, authAdminOrInscripteurOrPaiementManager, Professeur, PointageProf, COOLDOWN_POINTAGE_MS });

// ✅ Route pour le tableau du jour (tous les profs actifs + TOUS leurs pointages du jour)
require('./app-routes/pointage-profs').get12425({ app, authAdminOrInscripteurOrPaiementManager, Professeur, PointageProf });
// ✅ Route pour les données d'un mois entier (utilisée pour l'export Excel mensuel)
// Format attendu : "YYYY-MM" (ex: "2026-09")
require('./app-routes/pointage-profs').get12475({ app, authAdminOrInscripteurOrPaiementManager, Professeur, PointageProf });
// ✅ Route pour récupérer tous les pointages entre deux dates (pour export mois/période)
// Usage: GET /api/pointage-profs/periode?debut=2026-09-01&fin=2026-09-30
require('./app-routes/pointage-profs').get12513({ app, authAdminOrInscripteurOrPaiementManager, PointageProf });
// ============================================
// 10. GÉNÉRER RAPPORT PDF
// ============================================
require('./app-routes/paiements-mensuels').get12546({ app, authInscripteur, Etudiant, Payment });

// DELETE supprimer une image spécifique d'une activité (admin uniquement)
require('./app-routes/vie-scolaire').delete12626({ app, authAdminOrPaiementManager, mongoose, Activity, path, __dirname, fs });
require('./app-routes/rappels').get12676({ app, Rappel });
require('./app-routes/rappels').delete12686({ app, Rappel });

// ✅ Route pour envoyer un message
require('./app-routes/messages').post12696({ app, jwt, Message });

// ✅ Route pour marquer tous les messages d'une conversation comme lus
require('./app-routes/messages').patch12744({ app, jwt, Message });

// ✅ Route pour obtenir tous les messages pour un utilisateur
require('./app-routes/messages').get12780({ app, jwt, Message });

// ✅ Route pour obtenir les messages entre un professeur et un étudiant spécifique (pour le professeur)
require('./app-routes/messages').get12806({ app, authProfesseur, Message });

// ✅ Route pour obtenir les messages entre un étudiant et un professeur spécifique (pour l'étudiant)
require('./app-routes/messages').get12823({ app, authEtudiant, Message });

// ✅ Route pour obtenir les professeurs de l'étudiant
require('./app-routes/etudiant').get12840({ app, authEtudiant, Etudiant, Professeur });

// ✅ Route pour obtenir les professeurs avec leurs derniers messages (pour l'étudiant)


// ✅ Route pour vérifier le statut en ligne des utilisateurs
require('./app-routes/users').get12860({ app });

// ✅ Route pour obtenir les informations de l'utilisateur actuel (étudiant)
require('./app-routes/messages').get12876({ app, authEtudiant, Message });
require('./app-routes/admin-paiement').post12897({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager, bcrypt });

// 2. Lire tous les gestionnaires de paiement (GET)
require('./app-routes/admin-paiement').get12962({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager });

// 3. Lire un gestionnaire spécifique (GET)
require('./app-routes/admin-paiement').get13005({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager });

// 4. Mettre à jour un gestionnaire (PUT)
require('./app-routes/admin-paiement').put13036({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager, bcrypt });

// 5. Supprimer un gestionnaire (DELETE)
require('./app-routes/admin-paiement').delete13131({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager });

// 6. Activer/Désactiver un gestionnaire (PATCH)
require('./app-routes/admin-paiement').patch13180({ app, authAdminOrInscripteurOrPaiementManager, PaiementManager });






require('./app-routes/notifications').get13225({ app, authAdminOrInscripteurOrPaiementManager, Etudiant, Paiement, Presence, NotificationSupprimee, Evenement });
// Route pour voir les étudiants par cours avec leurs absences
require('./app-routes/professeur').get13500({ app, authProfesseur, Professeur, Etudiant, Presence });

// 7. Route supplémentaire : Statistiques des gestionnaires


require('./app-routes/messages').get13593({ app, authProfesseur, Message });

// Route : GET /api/messages/notifications-etudiant
require('./app-routes/notifications-etudiant').get13616({ app, authEtudiant, Message });

// Exemple Express
// backend route

require('./app-routes/update-profil').put13635({ app, authAdminOrInscripteurOrPaiementManager, Admin, bcrypt });
require('./app-routes/professeur').get13676({ app, authProfesseur, Professeur, Etudiant, Message });

require('./app-routes/messages').post13719({ app, authProfesseur, uploadMessageFile, Message });

// ✅ Route pour obtenir les informations du professeur connecté
require('./app-routes/professeur').get13756({ app, authProfesseur, Professeur });
// ===== ROUTES PROFILE ADMIN =====
console.log('🔧 Ajout des routes profile admin...');

require('./app-routes/admin-profile').get13770({ app, authAdminOrInscripteurOrPaiementManager, Admin });
// ====================================================================
// 📸 ROUTES UPLOAD PHOTO ÉTUDIANT - À COPIER DIRECTEMENT DANS APP.JS
// ====================================================================
// ⚠️ Ajouter APRÈS la ligne 80: app.use('/uploads', express.static('uploads'));
// ====================================================================

// Configuration multer pour les photos étudiants (3MB max)
const photoEtudiantStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = 'uploads/etudiants/';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'etudiant-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const uploadPhotoEtudiant = multer({
  storage: photoEtudiantStorage,
  limits: {
    fileSize: 3 * 1024 * 1024 // 3MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format de fichier non autorisé'), false);
    }
  }
});

// ====================================================================
// 📍 ROUTE 1: GET - Récupérer les informations de l'étudiant
// ====================================================================
require('./app-routes/etudiant').get13826({ app, authEtudiant, Etudiant });
// ============================================
// ROUTES BACKEND POUR LE STAFF
// À ajouter dans votre fichier de routes (server.js ou rapportsRoutes.js)
// ============================================

// GET - Récupérer tous les rapports (Pour Staff: Inscripteur et Paiement Manager)
require('./app-routes/rapports').get13872({ app, authAdminOrInscripteurOrPaiementManager, Rapport });

// GET - Récupérer un rapport spécifique (Pour Staff)
require('./app-routes/rapports').get13905({ app, authAdminOrInscripteurOrPaiementManager, Rapport });
// ============================================================
// ✅ ROUTES ADMIN DE LA QUEUE - à coller dans app.js / server.js
// (après vos autres routes, dans le même fichier où `app` existe)
//
// Imports nécessaires (s'ils n'existent pas déjà) :
//   const notificationQueue = require('./services/notificationQueue');
//   const Notification      = require('./models/Notification');
//   const NumeroBloque      = require('./models/NumeroBloque');
//   const whatsappService   = require('./services/whatsappService');
//
// ⚠️ Remplacez `authAdmin` par VOTRE middleware d'authentification admin.
//    Ne laissez JAMAIS ces routes sans protection.
// ============================================================

// 📊 État de la queue : en pause ? pourquoi ? combien de messages par statut ? numéros bloqués ?
require('./app-routes/queue').get13936({ app, authAdmin, notificationQueue });

// ▶️ REPRENDRE la queue tout de suite (à appeler juste après avoir réappairé le bridge)
require('./app-routes/queue').post13945({ app, authAdmin, notificationQueue });

// 🔁 Renvoyer une notification expirée / annulée / échouée (nouvelle fenêtre d'1 h)
//    ⚠️ Un numéro bloqué reste ignoré : le débloquer d'abord (route plus bas)
require('./app-routes/notifications').post13957({ app, authAdmin, Notification });

// 🚫 Liste des numéros actuellement bloqués
require('./app-routes/numeros-bloques').get13971({ app, authAdmin, NumeroBloque });

// ✅ Débloquer un numéro (ex: le parent a installé WhatsApp) — accepte 0660..., +212660... ou 212660...
require('./app-routes/numeros-bloques').delete13981({ app, authAdmin, whatsappService, NumeroBloque });

// POST - Générer PDF d'un rapport (Pour Staff)
require('./app-routes/rapports').post13992({ app, authAdminOrInscripteurOrPaiementManager, Rapport, path, __dirname, fs, printer });
// ====================================================================
// 📍 ROUTE 2: POST - Upload photo (UNE SEULE FOIS)
// ====================================================================
require('./app-routes/etudiant').post14154({ app, authEtudiant, uploadPhotoEtudiant, Etudiant, fs });

// ====================================================================
// ✅ TERMINÉ! Les routes sont prêtes:
// GET  http://localhost:5004/api/etudiant/photo/info
// POST http://localhost:5004/api/etudiant/photo/upload-photo
// ====================================================================
require('./app-routes/admin-profile').put14248({ app, authAdminOrInscripteurOrPaiementManager, Admin, bcrypt });

console.log('✅ Routes profile admin ajoutées');

// Lancer le serveur
const PORT = process.env.PORT || 5004;


app.get(
  '/api/professeur/resume-mobile',
  authProfesseur,
  async (req, res) => {

    res.set('Cache-Control', 'private, no-store');

    const classes = {
      $in: req.professeur.cours || []
    };

    const [
      totalCours,
      totalEtudiants,
      days
    ] = await Promise.all([

      Cours.countDocuments({
        nom: classes
      }),

      Etudiant.countDocuments({
        cours: classes,
        actif: true
      }),

      Presence.aggregate([

        {
          $match: {
            creePar: req.professeurId
          }
        },

        {
          $project: {
            date: {
              $ifNull: [
                '$dateSession',
                '$createdAt'
              ]
            },
            present: 1
          }
        },

        {
          $group: {

            _id: {
              $cond: [
                {
                  $gte: [
                    '$date',
                    new Date(Date.now() - 8 * 86400000)
                  ]
                },
                {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: '$date',
                    timezone: 'Africa/Casablanca'
                  }
                },
                null
              ]
            },

            n: { $sum: 1 },

            p: {
              $sum: {
                $cond: ['$present', 1, 0]
              }
            }
          }
        }

      ])

    ]);

    res.json({
      totalCours,
      totalEtudiants,
      days
    });
  }
);


app.use((err, req, res, next) => {

  if (res.headersSent) {
    return next(err);
  }

  if (!req.path.startsWith('/api/')) {
    return next(err);
  }

  const large =
    err.code === 'LIMIT_FILE_SIZE' ||
    err.status === 413;

  const status =
    large
      ? 413
      : err.name === 'MulterError'
        ? 400
        : err.status >= 400 && err.status < 600
          ? err.status
          : 500;

  res.locals.diag =
    /^Mongo/.test(err.name)
      ? 'DB-001'
      : err.name === 'MulterError'
        ? 'FILE-001'
        : 'EXPRESS';

  res.status(status).json({

    message:
      large
        ? 'Fichier trop volumineux'
        : status >= 500
          ? 'Service indisponible'
          : 'Requête invalide',

    ref: res.get('X-Request-Id')
  });
});

app.listen(PORT, () => {
    console.log(`🚀 Serveur lancé sur http://localhost:${PORT}`);
});
