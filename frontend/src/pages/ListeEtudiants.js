import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './ListeEtudiants.css';
import Sidebar from '../components/Sidebar';
import ExportEtudiants from '../components/ExportEtudiants';
import { Download } from 'lucide-react';
import RapportNotificationModal from '../components/RapportNotificationModal';
import EtudiantsArchives from '../components/EtudiantsArchives';
import { 
  User, 
  CheckCircle, 
  XCircle, 
  Phone, 
  Eye, 
  Edit, 
  BookOpen, 
  Calendar, 
  Cake, 
  MapPin,
  RotateCcw, X,
  Trash2,
  Mail,
  GraduationCap
} from "lucide-react";
import { Heart, FileText } from "lucide-react";
import { clearAppCache } from '../utils/clearCache';

// Liste complète des pays pour le select nationalité
const countriesList = [
  "Maroc", "Algérie", "Tunisie", "France", "Espagne", "Italie", "Allemagne", "Belgique", "Suisse", "Canada", "États-Unis", "Royaume-Uni", "Pays-Bas", "Portugal", "Turquie", "Égypte", "Arabie Saoudite", "Émirats Arabes Unis", "Qatar", "Liban", "Jordanie", "Sénégal", "Mali", "Côte d'Ivoire", "Gabon", "Cameroun", "Chine", "Japon", "Corée du Sud", "Russie", "Brésil", "Argentine", "Australie", "Inde", "Pakistan", "Afghanistan", "Soudan", "Palestine", "Irak", "Iran", "Syrie", "Libye", "Mauritanie", "Tchad", "Nigéria", "Afrique du Sud", "Suède", "Norvège", "Danemark", "Finlande", "Autriche", "Grèce", "Roumanie", "Bulgarie", "Hongrie", "Pologne", "Ukraine", "Mexique", "Chili", "Colombie", "Venezuela", "Pérou", "Bolivie", "Costa Rica", "Guatemala", "Honduras", "Nicaragua", "Panama", "Cuba", "Haïti", "République Dominicaine", "Jamaïque", "Trinité-et-Tobago", "Bahamas", "Barbade", "Saint-Kitts-et-Nevis", "Saint-Vincent-et-les-Grenadines", "Sainte-Lucie", "Antigua-et-Barbuda", "Dominique", "Grenade", "Suriname", "Guyana", "Paraguay", "Uruguay", "Équateur", "Salvador", "Belize", "Brunei", "Singapour", "Malaisie", "Indonésie", "Thaïlande", "Vietnam", "Philippines", "Mongolie", "Kazakhstan", "Ouzbékistan", "Turkménistan", "Kirghizistan", "Tadjikistan", "Azerbaïdjan", "Arménie", "Géorgie", "Estonie", "Lettonie", "Lituanie", "Slovaquie", "Slovénie", "Croatie", "Serbie", "Monténégro", "Macédoine du Nord", "Bosnie-Herzégovine", "Albanie", "Islande", "Irlande", "Luxembourg", "Liechtenstein", "Monaco", "Andorre", "Saint-Marin", "Vatican", "Malte", "Chypre", "Israël", "Nouvelle-Zélande", "Fidji", "Papouasie-Nouvelle-Guinée", "Samoa", "Tonga", "Vanuatu", "Îles Salomon", "Micronésie", "Palaos", "Nauru", "Tuvalu", "Kiribati", "Îles Marshall", "Timor oriental", "Bhoutan", "Népal", "Sri Lanka", "Maldives", "Bangladesh", "Myanmar", "Laos", "Cambodge", "Taïwan", "Hong Kong", "Macau", "Yémen", "Oman", "Koweït", "Bahreïn", "Djibouti", "Somalie", "Éthiopie", "Kenya", "Ouganda", "Tanzanie", "Rwanda", "Burundi", "Mozambique", "Zambie", "Zimbabwe", "Botswana", "Namibie", "Lesotho", "Swaziland", "Angola", "Congo", "République Démocratique du Congo", "Guinée", "Guinée-Bissau", "Guinée équatoriale", "Sierra Leone", "Libéria", "Ghana", "Togo", "Bénin", "Burkina Faso", "Niger", "Centrafrique", "Soudan du Sud", "Erythrée", "Cap-Vert", "Comores", "Seychelles", "Maurice", "Madagascar", "Sao Tomé-et-Principe", "Gambie", "Malawi", "Monténégro", "Kosovo"
];

const ListeEtudiants = () => {
  const [etudiants, setEtudiants] = useState([]);
  const [etudiantsFiltres, setEtudiantsFiltres] = useState([]);
  const [recherche, setRecherche] = useState('');
  const [filtreGenre, setFiltreGenre] = useState('');
  const [filtreCours, setFiltreCours] = useState('');
  const [filtreNiveau, setFiltreNiveau] = useState('');
  const [filtreActif, setFiltreActif] = useState('');
  const [filtreAnneeScolaire, setFiltreAnneeScolaire] = useState('2026/2027');
  const [pageActuelle, setPageActuelle] = useState(1);
  const [etudiantsParPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showRapportModal, setShowRapportModal] = useState(false);

  // Nouveaux états pour l'authentification avant export
  const [showExportAuthModal, setShowExportAuthModal] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [exportAuthError, setExportAuthError] = useState('');

  // Auth modal pour accéder aux archives
  const [showArchivesAuthModal, setShowArchivesAuthModal] = useState(false);
  const [archivesPassword, setArchivesPassword] = useState('');
  const [archivesAuthError, setArchivesAuthError] = useState('');

  // Role-based permission state
  const [userRole, setUserRole] = useState('');
  
  // États pour le modal d'ajout
  const [showModal, setShowModal] = useState(false);
  const [formAjout, setFormAjout] = useState({
    nomComplet: '',
    genre: 'Homme',
    dateNaissance: '',
    lieuNaissance: '',
    nationalite: '',
    nomCompletPere: '',
    nomCompletMere: '',
    travailPere: '',
    travailMere: '',
    niveau: '1AC',
    telephoneEtudiant: '',
    telephonePere: '',
    telephoneMere: '',
    codeMassar: '',
    cin: '',
    adresse: '',
    email: '@kastler.com',
    motDePasse: '',
    transport: false,
    cours: [],
    actif: true,
    prixTotal: 0,
    paye: false,
    pourcentageBourse: 0,
    typePaiement: 'Cash',
    anneeScolaire: '2026/2027'
  });
  const [vueMode, setVueMode] = useState('tableau');
  const [imageFile, setImageFile] = useState(null);
  const [listeCours, setListeCours] = useState([]);
  const [messageAjout, setMessageAjout] = useState('');
  const [loadingAjout, setLoadingAjout] = useState(false);
  
  // États pour le modal de visualisation
  const [showViewModal, setShowViewModal] = useState(false);
  const [etudiantSelectionne, setEtudiantSelectionne] = useState(null);
  
  // États pour le modal de modification
  const [showEditModal, setShowEditModal] = useState(false);
  const [formModifier, setFormModifier] = useState({
    nomComplet: '',
    genre: 'Homme',
    dateNaissance: '',
    lieuNaissance: '',
    nationalite: '',
    nomCompletPere: '',
    nomCompletMere: '',
    travailPere: '',
    travailMere: '',
    niveau: '1AC',
    telephoneEtudiant: '',
    telephonePere: '',
    telephoneMere: '',
    codeMassar: '',
    cin: '',
    adresse: '',
    email: '',
    motDePasse: '',
    transport: false,
    cours: [],
    actif: true,
    prixTotal: 0,
    paye: false,
    pourcentageBourse: 0,
    typePaiement: 'Cash',
    anneeScolaire: '2026/2027'
  });
  const [imageFileModifier, setImageFileModifier] = useState(null);
  const [messageModifier, setMessageModifier] = useState('');
  const [loadingModifier, setLoadingModifier] = useState(false);
  const [etudiantAModifier, setEtudiantAModifier] = useState(null);
  const [showArchivesModal, setShowArchivesModal] = useState(false);

  // États pour le modal de suppression
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteCode, setDeleteCode] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [etudiantASupprimer, setEtudiantASupprimer] = useState(null);
  
  const navigate = useNavigate();

  // Niveaux disponibles mis à jour selon vos spécifications
  const niveauxDisponibles = [
    "1AC", "2AC", "3AC", "Tronc Commun", "1BAC SC", "1BAC Économie", "2BAC PC", "2BAC Économie"
  ];

  // Helper pour obtenir les cours selon le niveau
  const coursPourNiveau = (liste, niveau) => {
    if (!niveau) return liste;
    
    const coursCorrespondants = liste.filter(c => {
      const niveauCours = c.niveau || c.nom || '';
      
      if (niveauCours.toLowerCase() === niveau.toLowerCase()) {
        return true;
      }
      
      if (niveauCours.toLowerCase().startsWith(niveau.toLowerCase())) {
        const suffixe = niveauCours.substring(niveau.length).trim();
        
        if (suffixe === '') {
          return true;
        }
        
        if (suffixe.startsWith(' ')) {
          const suffixeNettoye = suffixe.substring(1);
          return /^[A-Z0-9\s]*$/i.test(suffixeNettoye);
        }
        
        return /^[A-Z]$/i.test(suffixe);
      }
      
      return false;
    });
    
    return coursCorrespondants;
  };

  // Calculer les cours disponibles selon le niveau
  const coursDisponiblesAjout = useMemo(
    () => coursPourNiveau(listeCours, formAjout.niveau),
    [listeCours, formAjout.niveau]
  );

  const coursDisponiblesModifier = useMemo(
    () => coursPourNiveau(listeCours, formModifier.niveau),
    [listeCours, formModifier.niveau]
  );

  useEffect(() => {
    const role = localStorage.getItem('role') || '';
    setUserRole(role);
    fetchEtudiants();
    fetchCours();
  }, []);

  useEffect(() => {
    const checkRapportsAujourdhui = async () => {
      try {
        const token = localStorage.getItem('token');
        const role = localStorage.getItem('role');
        
        if (!token || role !== 'admin') return;

        const headers = { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        };
        
        const res = await fetch('/api/rapports/admin/rapports', { headers });
        if (!res.ok) return;
        
        const data = await res.json();
        
        const aujourdhui = new Date();
        aujourdhui.setHours(0, 0, 0, 0);
        
        const rapportsDuJour = data.filter(r => {
          const dateRapport = new Date(r.date);
          dateRapport.setHours(0, 0, 0, 0);
          return dateRapport.getTime() === aujourdhui.getTime();
        });

        if (rapportsDuJour.length > 0) {
          setShowRapportModal(true);
        }
      } catch (error) {
        console.error('Erreur vérification rapports:', error);
      }
    };

    checkRapportsAujourdhui();
  }, []);

  useEffect(() => {
    filtrerEtudiants();
  }, [etudiants, recherche, filtreGenre, filtreCours, filtreNiveau, filtreActif, filtreAnneeScolaire]);

  const fetchEtudiants = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      
      try {
        const res = await axios.get('/api/etudiants/filtered', { headers });
        setEtudiants(res.data);
      } catch (err) {
        const res = await axios.get('/api/etudiants', { headers });
        setEtudiants(res.data);
      }
    } catch (err) {
      console.error('Erreur fetchEtudiants:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCours = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get('/api/cours', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setListeCours(res.data);
    } catch (err) {
      console.error('Erreur lors du chargement des cours:', err);
    }
  };

  const filtrerEtudiants = () => {
    let resultats = etudiants;

    if (recherche) {
      resultats = resultats.filter(e =>
        (e.nomComplet && e.nomComplet.toLowerCase().includes(recherche.toLowerCase())) ||
        (e.telephoneEtudiant && e.telephoneEtudiant.includes(recherche)) ||
        (e.email && e.email.toLowerCase().includes(recherche.toLowerCase())) ||
        (e.codeMassar && e.codeMassar.toLowerCase().includes(recherche.toLowerCase())) ||
        (e.cin && e.cin.toLowerCase().includes(recherche.toLowerCase()))
      );
    }

    if (filtreGenre) {
      resultats = resultats.filter(e => e.genre === filtreGenre);
    }

    if (filtreCours) {
      resultats = resultats.filter(e => 
        e.cours.some(cours => cours.toLowerCase().includes(filtreCours.toLowerCase()))
      );
    }

    if (filtreNiveau) {
      resultats = resultats.filter(e => e.niveau === filtreNiveau);
    }

    if (filtreActif !== '') {
      resultats = resultats.filter(e => e.actif === (filtreActif === 'true'));
    }

    if (filtreAnneeScolaire) {
      resultats = resultats.filter(e => e.anneeScolaire === filtreAnneeScolaire);
    }

    setEtudiantsFiltres(resultats);
    setPageActuelle(1);
  };

  // Fonctions pour le modal d'ajout
  const openModal = () => {
    setShowModal(true);
    setMessageAjout('');
  };

  const closeModal = () => {
    setShowModal(false);
    setFormAjout({
      nomComplet: '',
      genre: 'Homme',
      dateNaissance: '',
      lieuNaissance: '',
      nationalite: '',
      nomCompletPere: '',
      nomCompletMere: '',
      travailPere: '',
      travailMere: '',
      niveau: '1AC',
      telephoneEtudiant: '',
      telephonePere: '',
      telephoneMere: '',
      codeMassar: '',
      cin: '',
      adresse: '',
      email: '',
      motDePasse: '',
      transport: false,
      cours: [],
      actif: true,
      prixTotal: 0,
      paye: false,
      pourcentageBourse: 0,
      typePaiement: 'Cash',
      anneeScolaire: '2026/2027'
    });
    setImageFile(null);
    setMessageAjout('');
  };

  const handleChangeAjout = (e) => {
    const { name, value, type, checked } = e.target;
    const parseBool = (v) => (v === true || v === 'true');
    
    if (type === 'checkbox') {
      setFormAjout({ ...formAjout, [name]: checked });
    } else if (name === 'paye') {
      setFormAjout({ ...formAjout, [name]: parseBool(value) });
    } else {
      setFormAjout({ ...formAjout, [name]: value });
    }
  };

  const handleSelectCoursAjout = (coursNom) => {
    const nouveauxCours = formAjout.cours.includes(coursNom)
      ? formAjout.cours.filter(c => c !== coursNom)
      : [...formAjout.cours, coursNom];
    setFormAjout({ ...formAjout, cours: nouveauxCours });
  };

  const handleImageChangeAjout = (e) => {
    setImageFile(e.target.files[0]);
  };

  const handleSubmitAjout = async (e) => {
    e.preventDefault();
    setLoadingAjout(true);

    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();

      Object.keys(formAjout).forEach(key => {
        if (key === 'cours') {
          formAjout.cours.forEach(c => formData.append('cours', c));
        } else if (typeof formAjout[key] === 'boolean') {
          formData.append(key, formAjout[key].toString());
        } else {
          formData.append(key, formAjout[key]);
        }
      });

      if (imageFile) formData.append('image', imageFile);

      const response = await axios.post('/api/etudiants', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      setMessageAjout('✅ Étudiant ajouté avec succès');
      await fetchEtudiants();

      setFormAjout({
        nomComplet: '',
        genre: 'Homme',
        dateNaissance: '',
        lieuNaissance: '',
        nationalite: '',
        nomCompletPere: '',
        nomCompletMere: '',
        travailPere: '',
        travailMere: '',
        niveau: '1AC',
        telephoneEtudiant: '',
        telephonePere: '',
        telephoneMere: '',
        codeMassar: '',
        cin: '',
        adresse: '',
        email: '',
        motDePasse: '',
        transport: false,
        cours: [],
        actif: true,
        prixTotal: 0,
        paye: false,
        pourcentageBourse: 0,
        typePaiement: 'Cash',
        anneeScolaire: '2026/2027'
      });
      setImageFile(null);

      setTimeout(() => {
        closeModal();
      }, 2000);

    } catch (err) {
      console.error('❌ Erreur:', err.response?.data);
      setMessageAjout('❌ Erreur: ' + (err.response?.data?.message || 'Erreur inconnue'));
    } finally {
      setLoadingAjout(false);
    }
  };

  // Fonctions pour le modal de modification
  const openEditModal = (etudiant) => {
    console.log('✅ Données étudiant reçues:', etudiant);
    setEtudiantAModifier(etudiant);
    setFormModifier({
      nomComplet: etudiant.nomComplet || '',
      genre: etudiant.genre || 'Homme',
      dateNaissance: etudiant.dateNaissance ? etudiant.dateNaissance.slice(0, 10) : '',
      lieuNaissance: etudiant.lieuNaissance || '',
      nationalite: etudiant.nationalite || '',
      nomCompletPere: etudiant.nomCompletPere || '',
      nomCompletMere: etudiant.nomCompletMere || '',
      travailPere: etudiant.travailPere || '',
      travailMere: etudiant.travailMere || '',
      niveau: etudiant.niveau || '1AC',
      telephoneEtudiant: etudiant.telephoneEtudiant || '',
      telephonePere: etudiant.telephonePere || '',
      telephoneMere: etudiant.telephoneMere || '',
      codeMassar: etudiant.codeMassar || '',
      cin: etudiant.cin || '',
      adresse: etudiant.adresse || '',
      email: etudiant.email || '',
      motDePasse: '',
      transport: etudiant.transport === true,
      cours: Array.isArray(etudiant.cours) ? etudiant.cours : [],
      actif: etudiant.actif === true,
      prixTotal: etudiant.prixTotal || 0,
      paye: etudiant.paye === true,
      pourcentageBourse: etudiant.pourcentageBourse || 0,
      typePaiement: etudiant.typePaiement || 'Cash',
      anneeScolaire: etudiant.anneeScolaire || '2026/2027'
    });
    setImageFileModifier(null);
    setMessageModifier('');
    setShowEditModal(true);
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEtudiantAModifier(null);
    setFormModifier({
      nomComplet: '',
      genre: 'Homme',
      dateNaissance: '',
      lieuNaissance: '',
      nationalite: '',
      nomCompletPere: '',
      nomCompletMere: '',
      travailPere: '',
      travailMere: '',
      niveau: '1AC',
      telephoneEtudiant: '',
      telephonePere: '',
      telephoneMere: '',
      codeMassar: '',
      cin: '',
      adresse: '',
      email: '',
      motDePasse: '',
      transport: false,
      cours: [],
      actif: true,
      prixTotal: 0,
      paye: false,
      pourcentageBourse: 0,
      typePaiement: 'Cash',
      anneeScolaire: '2026/2027'
    });
    setImageFileModifier(null);
    setMessageModifier('');
  };

  const handleChangeModifier = (e) => {
    const { name, value, type, checked } = e.target;
    const parseBool = (v) => (v === true || v === 'true');
    
    if (type === 'checkbox') {
      setFormModifier({ ...formModifier, [name]: checked });
    } else if (name === 'paye') {
      setFormModifier({ ...formModifier, [name]: parseBool(value) });
    } else {
      setFormModifier({ ...formModifier, [name]: value });
    }
  };

  const handleSelectCoursModifier = (coursNom) => {
    const nouveauxCours = formModifier.cours.includes(coursNom)
      ? formModifier.cours.filter(c => c !== coursNom)
      : [...formModifier.cours, coursNom];
    setFormModifier({ ...formModifier, cours: nouveauxCours });
  };

  const handleImageChangeModifier = (e) => {
    setImageFileModifier(e.target.files[0]);
  };

  const handleSubmitModifier = async (e) => {
    e.preventDefault();
    setLoadingModifier(true);

    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();

      Object.keys(formModifier).forEach(key => {
        if (key === 'cours') {
          formModifier.cours.forEach(c => formData.append('cours', c));
        } else if (key === 'motDePasse' && formModifier.motDePasse.trim() === '') {
          return;
        } else if (typeof formModifier[key] === 'boolean') {
          formData.append(key, formModifier[key].toString());
        } else {
          formData.append(key, formModifier[key]);
        }
      });

      if (imageFileModifier) formData.append('image', imageFileModifier);

      const response = await axios.put(`/api/etudiants/${etudiantAModifier._id}`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      setMessageModifier('✅ Étudiant modifié avec succès');
      await fetchEtudiants();

      setTimeout(() => {
        closeEditModal();
      }, 2000);

    } catch (err) {
      console.error('❌ Erreur modification:', err.response?.data);
      setMessageModifier('❌ Erreur: ' + (err.response?.data?.message || 'Erreur inconnue'));
    } finally {
      setLoadingModifier(false);
    }
  };

  const handleToggleActif = async (id) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.patch(`/api/etudiants/${id}/actif`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setEtudiants(etudiants.map(e => e._id === id ? res.data : e));
    } catch (err) {
      console.error('Erreur toggle actif:', err);
    }
  };

  const handleDelete = (etudiant) => {
    setEtudiantASupprimer(etudiant);
    setDeleteCode('');
    setDeleteError('');
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async (e) => {
    e.preventDefault();
    
    if (deleteCode !== 'allahakbir') {
      setDeleteError('❌ Code incorrect. Veuillez réessayer.');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`/api/etudiants/${etudiantASupprimer._id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setEtudiants(etudiants.filter(e => e._id !== etudiantASupprimer._id));
      
      setShowDeleteModal(false);
      setEtudiantASupprimer(null);
      setDeleteCode('');
      setDeleteError('');
      
    } catch (err) {
      console.error('Erreur archivage:', err);
      setDeleteError('❌ Erreur lors de l\'archivage');
    }
  };

  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setEtudiantASupprimer(null);
    setDeleteCode('');
    setDeleteError('');
  };

  const handleEdit = (etudiant) => {
    openEditModal(etudiant);
  };

  const handleView = (etudiant) => {
    setEtudiantSelectionne(etudiant);
    setShowViewModal(true);
  };

  const closeViewModal = () => {
    setShowViewModal(false);
    setEtudiantSelectionne(null);
  };

  const viderFiltres = () => {
    setRecherche('');
    setFiltreGenre('');
    setFiltreCours('');
    setFiltreNiveau('');
    setFiltreActif('');
    setFiltreAnneeScolaire('2026/2027');
  };

  const formatDate = (isoDate) => {
    if (!isoDate) return 'N/A';
    const date = new Date(isoDate);
    const jour = String(date.getDate()).padStart(2, '0');
    const mois = String(date.getMonth() + 1).padStart(2, '0');
    const annee = date.getFullYear();
    return `${jour}-${mois}-${annee}`;
  };

  const calculerAge = (dateNaissance) => {
    const dob = new Date(dateNaissance);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  };

  const handleLogout = async () => {
    localStorage.removeItem('token');
    sessionStorage.clear();
    await clearAppCache();
    window.location.href = '/login';
  };

  // Pagination
  const indexDernierEtudiant = pageActuelle * etudiantsParPage;
  const indexPremierEtudiant = indexDernierEtudiant - etudiantsParPage;
  const etudiantsActuels = etudiantsFiltres.slice(indexPremierEtudiant, indexDernierEtudiant);
  const totalPages = Math.ceil(etudiantsFiltres.length / etudiantsParPage);

  const changerPage = (numerePage) => {
    setPageActuelle(numerePage);
  };

  // Obtenir tous les cours uniques pour le filtre
  const coursUniques = [...new Set(etudiants.flatMap(e => e.cours))];
  const anneesUniques = [...new Set(etudiants.map(e => e.anneeScolaire).filter(Boolean))].sort().reverse();

  if (loading) {
    return <div className="loading">Chargement des étudiants...</div>;
  }

  // Permission helper - MODIFIÉ POUR CACHER LES CHAMPS FINANCIERS
  const canViewFinance = () => {
    return false; // ← TOUJOURS false pour cacher les champs
  };

  // Handlers du modal d'authentification Archives
  const handleSubmitArchivesAuth = (e) => {
    e.preventDefault();
    const correct = 'errakiabdelmajid';
    if (archivesPassword === correct) {
      setShowArchivesAuthModal(false);
      setShowArchivesModal(true);
      setArchivesPassword('');
      setArchivesAuthError('');
    } else {
      setArchivesAuthError('Mot de passe incorrect');
      setArchivesPassword('');
    }
  };
  
  const closeArchivesAuth = () => {
    setShowArchivesAuthModal(false);
    setArchivesPassword('');
    setArchivesAuthError('');
  };

  // --- Ajout : handlers pour l'authentification avant export ---
  const openExportAuth = () => {
    setExportPassword('');
    setExportAuthError('');
    setShowExportAuthModal(true);
  };

  const handleSubmitExportAuth = (e) => {
    e.preventDefault();
    if (exportPassword === 'abdoraki2001') {
      setShowExportAuthModal(false);
      setShowExportModal(true);
      setExportPassword('');
      setExportAuthError('');
    } else {
      setExportAuthError('Mot de passe incorrect. Veuillez réessayer.');
    }
  };

  return (
    <div className="liste-etudiants-container" style={{
      background: 'linear-gradient(135deg, #EBF8FF 0%, #E0F2FE 100%)'
    }}>
      <Sidebar onLogout={handleLogout} />

      <div className="header" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <h2 style={{ width: '100%', textAlign: 'center' }}>Liste des Étudiants</h2>
        <div className="header-actions">
          <div className="stats">
            Total: {etudiantsFiltres.length} étudiants
            {canViewFinance() && (
              <span style={{ marginLeft: '20px', color: '#666', fontSize: '0.9em' }}>
                Mode: {userRole === 'admin' ? 'Administrateur' : 'Gestionnaire de paiements'}
              </span>
            )}
          </div>
          
          {/* Boutons de basculement vue */}
          <div className="vue-toggle">
            <button 
              onClick={() => setVueMode('tableau')}
              className={`btn-vue ${vueMode === 'tableau' ? 'active' : ''}`}
            >
              Tableau
            </button>
            <button 
              onClick={() => setVueMode('carte')}
              className={`btn-vue ${vueMode === 'carte' ? 'active' : ''}`}
            >
              Cartes
            </button>
          </div>
          <button 
            onClick={() => {
              setArchivesPassword('');
              setArchivesAuthError('');
              setShowArchivesAuthModal(true);
            }}
            className="btn-archives"
            style={{
              background: '#8b5cf6',
              color: 'white',
              border: 'none',
              padding: '8px 16px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            Archives
          </button>
          
          <button 
            onClick={openExportAuth} 
            className="btn-export-excel"
            title="Exporter vers Excel"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#0369a1',
              color: '#fff',
              border: 'none',
              padding: '6px 10px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px'
            }}
          >
            <Download size={18} />
            Exporter Excel
          </button>
          
          <button onClick={openModal} className="btn-ajouter-etudiant">
            Ajouter un étudiant
          </button>
          
        </div>
      </div>

      {/* Section des filtres */}
      <div className="filtres-section">
        <div className="filtres-row">
          <div className="filtre-groupe">
            <label>Rechercher:</label>
            <input
              type="text"
              placeholder="Nom, téléphone, email ou Code Massar..."
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              className="input-recherche"
            />
          </div>

          <div className="filtre-groupe">
            <label>Genre:</label>
            <select
              value={filtreGenre}
              onChange={(e) => setFiltreGenre(e.target.value)}
              className="select-filtre"
            >
              <option value="">Tous</option>
              <option value="Homme">Homme</option>
              <option value="Femme">Femme</option>
            </select>
          </div>

          <div className="filtre-groupe">
            <label>Niveau:</label>
            <select
              value={filtreNiveau}
              onChange={(e) => setFiltreNiveau(e.target.value)}
              className="select-filtre"
            >
              <option value="">Tous les niveaux</option>
              {niveauxDisponibles.map(niveau => (
                <option key={niveau} value={niveau}>{niveau}</option>
              ))}
            </select>
          </div>
          
          <div className="filtre-groupe">
            <label>Classe:</label>
            <select
              value={filtreCours}
              onChange={(e) => setFiltreCours(e.target.value)}
              className="select-filtre"
            >
              <option value="">Tous les classes</option>
              {coursUniques.map(cours => (
                <option key={cours} value={cours}>{cours}</option>
              ))}
            </select>
          </div>

          <div className="filtre-groupe">
            <label>Statut:</label>
            <select
              value={filtreActif}
              onChange={(e) => setFiltreActif(e.target.value)}
              className="select-filtre"
            >
              <option value="">Tous</option>
              <option value="true">Actif</option>
              <option value="false">Inactif</option>
            </select>
          </div>

          <div className="filtre-groupe">
            <label>Année Scolaire:</label>
            <select
              value={filtreAnneeScolaire}
              onChange={(e) => setFiltreAnneeScolaire(e.target.value)}
              className="select-filtre"
            >
              <option value="">Toutes les années</option>
              {anneesUniques.map(annee => (
                <option key={annee} value={annee}>{annee}</option>
              ))}
            </select>
          </div>

          <button onClick={viderFiltres} className="btn-vider-filtres">
            Vider les filtres
          </button>
        </div>
      </div>

      {/* Vue Tableau ou Cartes */}
      {vueMode === 'tableau' ? (
        // VUE TABLEAU with conditional finance columns
        <div className="tableau-container">
          <table className="tableau-etudiants">
            <thead>
              <tr>
                <th>Nom Complet</th>
                <th>Genre</th>
                <th>CIN</th>
                <th>Niveau</th>
                <th>Date de Naissance</th>
                <th>Âge</th>
                <th>Tél. Étudiant</th>
                <th>Code Massar</th>
                <th>Classe</th>
                <th>Statut</th>
                <th>Image</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {etudiantsActuels.length === 0 ? (
                <tr>
                  <td colSpan="12" className="aucun-resultat">
                    Aucun étudiant trouvé
                  </td>
                </tr>
              ) : (
                etudiantsActuels.map((e) => (
                  <tr key={e._id}>
                    <td className="nom-colonne">{e.nomComplet}</td>
                    <td>{e.genre}</td>
                    <td>{e.cin || '—'}</td>
                    <td className="niveau-colonne">
                      <span className="niveau-badge">
                        <GraduationCap size={16} className="inline mr-1" />
                        {e.niveau || 'Non défini'}
                      </span>
                    </td>
                    <td>{formatDate(e.dateNaissance)}</td>
                    <td>{calculerAge(e.dateNaissance)} ans</td>
                    <td>{e.telephoneEtudiant}</td>
                    <td>{e.codeMassar}</td>
                    <td className="cours-colonne">
                      {(Array.isArray(e.cours) && e.cours.length > 0) ? e.cours.join(', ') : ''}
                    </td>
                    <td className="statut-colonne">
                      <div className="toggle-switch-container">
                        <span className={`statut-text ${e.actif ? 'actif' : 'inactif'}`}>
                          {e.actif ? 'Actif' : 'Inactif'}
                        </span>
                        <label className="toggle-switch">
                          <input
                            type="checkbox"
                            checked={e.actif}
                            onChange={() => handleToggleActif(e._id)}
                          />
                          <span className="slider"></span>
                        </label>
                      </div>
                    </td>
                    <td className="image-colonne">
                      {e.image ? (
                        <img 
                          src={`${e.image}`} 
                          alt="etudiant" 
                          className="image-etudiant"
                        />
                      ) : (
                        <div className="pas-image">N/A</div>
                      )}
                    </td>
                    <td className="actions-colonne" style={{ 
                      minWidth: '300px', 
                      width: '300px', 
                      padding: '8px',
                      textAlign: 'center',
                      overflow: 'visible'
                    }}>
                      <div style={{ 
                        display: 'flex', 
                        gap: '3px', 
                        justifyContent: 'center',
                        flexWrap: 'nowrap',
                        alignItems: 'center',
                        width: '100%'
                      }}>
                        <button 
                          onClick={() => handleView(e)}
                          title="Voir détails"
                          style={{
                            background: '#3b82f6',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px',
                            padding: '5px 8px',
                            cursor: 'pointer',
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            minWidth: '70px',
                            justifyContent: 'center',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <Eye size={12} />
                          Voir
                        </button>
                        <button 
                          onClick={() => handleEdit(e)}
                          title="Modifier"
                          style={{
                            background: '#10b981',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px',
                            padding: '5px 8px',
                            cursor: 'pointer',
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            minWidth: '80px',
                            justifyContent: 'center',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <Edit size={12} />
                          Modifier
                        </button>
                        <button 
                          onClick={() => navigate(`/etudiants/${e._id}/fiche-sante`)}
                          title="Fiche Santé"
                          style={{ background: '#EF4444', color: 'white', border: 'none', borderRadius: '4px', padding: '5px 8px', cursor: 'pointer', fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <Heart size={12} /> Santé
                        </button>
                        <button 
                          onClick={() => navigate(`/etudiants/${e._id}/reglement`)}
                          title="Règlement Intérieur"
                          style={{ background: '#8B5CF6', color: 'white', border: 'none', borderRadius: '4px', padding: '5px 8px', cursor: 'pointer', fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <FileText size={12} /> Règlement
                        </button>
                        <button 
                          onClick={() => handleDelete(e)}
                          title="Supprimer"
                          style={{
                            background: '#dc2626',
                            color: 'white',
                            border: '2px solid #dc2626',
                            borderRadius: '4px',
                            padding: '6px 10px',
                            cursor: 'pointer',
                            fontSize: '11px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            minWidth: '100px',
                            justifyContent: 'center',
                            whiteSpace: 'nowrap',
                            fontWeight: 'bold'
                          }}
                        >
                          <Trash2 size={14} />
                          SUPPRIMER
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        // VUE CARTES
        <div className="cartes-container">
          {etudiantsActuels.length === 0 ? (
            <div className="aucun-resultat-cartes">
              Aucun étudiant trouvé
            </div>
          ) : (
            <div className="cartes-grid">
              {etudiantsActuels.map((e) => (
                <div key={e._id} className="carte-etudiant">
                  <div className="carte-header">
                    <div className="carte-image">
                      {e.image ? (
                        <img 
                          src={`${e.image}`} 
                          alt="etudiant" 
                          className="carte-photo"
                        />
                      ) : (
                        <div className="carte-placeholder">
                          <User size={24} />
                        </div>
                      )}
                    </div>
                    <div className="carte-statut">
                      <span className={`statut-badge ${e.actif ? 'actif' : 'inactif'}`}>
                        {e.actif ? <CheckCircle size={16} /> : <XCircle size={16} />}
                      </span>
                    </div>
                  </div>
                  
                  <div className="carte-content">
                    <h3 className="carte-nom">{e.nomComplet}</h3>
                    <div className="carte-info">
                      <div className="carte-detail">
                        <span className="carte-label">Genre:</span>
                        <span>
                          <User size={16} className="inline mr-1" /> {e.genre}
                        </span>
                      </div>
                      <div className="carte-detail">
                        <span className="carte-label">Niveau:</span>
                        <span>
                          <GraduationCap size={16} className="inline mr-1" /> {e.niveau || 'Non défini'}
                        </span>
                      </div>
                      <div className="carte-detail">
                        <span className="carte-label">Âge:</span>
                        <span>{calculerAge(e.dateNaissance)} ans</span>
                      </div>
                      <div className="carte-detail">
                        <span className="carte-label">Tél. Étudiant:</span>
                        <span>
                          <Phone size={16} className="inline mr-1" /> {e.telephoneEtudiant}
                        </span>
                      </div>
                      <div className="carte-detail">
                        <span className="carte-label">Code Massar:</span>
                        <span>{e.codeMassar}</span>
                      </div>
                      <div className="carte-detail">
                        <span className="carte-label">CIN:</span>
                        <span>{e.cin || '—'}</span>
                      </div>
                      <div className="carte-detail">
                        <span className="carte-label">Email:</span>
                        <span>
                          <Mail size={16} className="inline mr-1" /> {e.email}
                        </span>
                      </div>
                      <div className="carte-detail cours-detail">
                        <span className="carte-label">Classe:</span>
                        <div className="carte-cours">
                          {(Array.isArray(e.cours) && e.cours.length > 0) ? (
                            e.cours.map((cours, index) => (
                              <span key={index} className="cours-tag">{cours}</span>
                            ))
                          ) : (
                            <span className="no-cours">Aucun classe</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="carte-actions">
                    <button 
                      onClick={() => handleView(e)}
                      className="btn-carte btn-voir"
                      title="Voir détails"
                    >
                      <Eye size={16} />
                    </button>
                    <button 
                      onClick={() => handleEdit(e)}
                      className="btn-carte btn-modifier"
                      title="Modifier"
                    >
                      <Edit size={16} />
                    </button>
                    <button
                      onClick={() => navigate(`/etudiants/${e._id}/fiche-sante`)}
                      className="btn-carte btn-sante"
                      title="Fiche Santé"
                      style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '8px', borderRadius: '6px' }}
                    >
                      <Heart size={16} />
                    </button>
                    <button 
                      onClick={() => handleToggleActif(e._id)}
                      className="btn-carte btn-toggle"
                      title={e.actif ? 'Désactiver' : 'Activer'}
                    >
                      <RotateCcw size={16} />
                    </button>
                    <button 
                      onClick={() => handleDelete(e)}
                      className="btn-carte btn-supprimer"
                      title="Supprimer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="pagination">
          <button
            onClick={() => changerPage(pageActuelle - 1)}
            disabled={pageActuelle === 1}
            className="btn-pagination"
          >
            ← Précédent
          </button>

          <div className="numeros-pages">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(numero => (
              <button
                key={numero}
                onClick={() => changerPage(numero)}
                className={`btn-page ${pageActuelle === numero ? 'active' : ''}`}
              >
                {numero}
              </button>
            ))}
          </div>

          <button
            onClick={() => changerPage(pageActuelle + 1)}
            disabled={pageActuelle === totalPages}
            className="btn-pagination"
          >
            Suivant →
          </button>

          <div className="info-pagination">
            Page {pageActuelle} sur {totalPages} 
            ({indexPremierEtudiant + 1}-{Math.min(indexDernierEtudiant, etudiantsFiltres.length)} sur {etudiantsFiltres.length})
          </div>
        </div>
      )}

      {/* Modal d'ajout d'étudiant - CHAMPS FINANCIERS CACHÉS */}
      {showModal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Ajouter un étudiant</h3>
              <button className="btn-fermer-modal" onClick={closeModal}>×</button>
            </div>
            
            <form onSubmit={handleSubmitAjout} className="form-ajout-etudiant">
              <div className="form-row">
                <div className="form-group">
                  <label>Nom Complet *</label>
                  <input
                    type="text"
                    name="nomComplet"
                    placeholder="Nom complet"
                    value={formAjout.nomComplet}
                    onChange={handleChangeAjout}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Genre *</label>
                  <select name="genre" value={formAjout.genre} onChange={handleChangeAjout}>
                    <option value="Homme">Homme</option>
                    <option value="Femme">Femme</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Date de Naissance *</label>
                  <input
                    type="date"
                    name="dateNaissance"
                    value={formAjout.dateNaissance}
                    onChange={handleChangeAjout}
                  />
                </div>

                <div className="form-group">
                  <label>Lieu de Naissance *</label>
                  <input
                    type="text"
                    name="lieuNaissance"
                    placeholder="Lieu de naissance"
                    value={formAjout.lieuNaissance}
                    onChange={handleChangeAjout}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Nationalité *</label>
                  <select
                    name="nationalite"
                    value={formAjout.nationalite}
                    onChange={handleChangeAjout}
                  >
                    <option value="">Sélectionner un pays...</option>
                    {countriesList.map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Niveau *</label>
                  <select name="niveau" value={formAjout.niveau} onChange={handleChangeAjout}>
                    {niveauxDisponibles.map(niveau => (
                      <option key={niveau} value={niveau}>{niveau}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Nom Complet du Père *</label>
                  <input
                    type="text"
                    name="nomCompletPere"
                    placeholder="Nom complet du père"
                    value={formAjout.nomCompletPere}
                    onChange={handleChangeAjout}
                  />
                </div>

                <div className="form-group">
                  <label>Nom Complet de la Mère *</label>
                  <input
                    type="text"
                    name="nomCompletMere"
                    placeholder="Nom complet de la mère"
                    value={formAjout.nomCompletMere}
                    onChange={handleChangeAjout}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Travail du Père</label>
                  <input
                    type="text"
                    name="travailPere"
                    placeholder="Profession du père (optionnel)"
                    value={formAjout.travailPere}
                    onChange={handleChangeAjout}
                  />
                </div>

                <div className="form-group">
                  <label>Travail de la Mère</label>
                  <input
                    type="text"
                    name="travailMere"
                    placeholder="Profession de la mère (optionnel)"
                    value={formAjout.travailMere}
                    onChange={handleChangeAjout}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Téléphone Père</label>
                  <input
                    type="text"
                    name="telephonePere"
                    placeholder="Téléphone du père (optionnel)"
                    value={formAjout.telephonePere}
                    onChange={handleChangeAjout}
                  />
                </div>

                <div className="form-group">
                  <label>Téléphone Mère</label>
                  <input
                    type="text"
                    name="telephoneMere"
                    placeholder="Téléphone de la mère (optionnel)"
                    value={formAjout.telephoneMere}
                    onChange={handleChangeAjout}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Téléphone Étudiant *</label>
                  <input
                    type="text"
                    name="telephoneEtudiant"
                    placeholder="Téléphone de l'étudiant"
                    value={formAjout.telephoneEtudiant}
                    onChange={handleChangeAjout}
                  />
                </div>

                <div className="form-group">
                  <label>Code Massar *</label>
                  <input
                    type="text"
                    name="codeMassar"
                    placeholder="Code Massar"
                    value={formAjout.codeMassar}
                    onChange={handleChangeAjout}
                  />
                </div>
                <div className="form-group">
                  <label>CIN</label>
                  <input
                    type="text"
                    name="cin"
                    placeholder="CIN (ex: AB123456)"
                    value={formAjout.cin}
                    onChange={handleChangeAjout}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Email *</label>
                  <input
                    type="email"
                    name="email"
                    placeholder="Email"
                    value={formAjout.email}
                    onChange={handleChangeAjout}
                  />
                </div>

                <div className="form-group">
                  <label>Mot de Passe *</label>
                  <input
                    type="password"
                    name="motDePasse"
                    placeholder="Mot de passe (minimum 6 caractères)"
                    value={formAjout.motDePasse}
                    onChange={handleChangeAjout}
                    minLength="6"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Adresse</label>
                <textarea
                  name="adresse"
                  placeholder="Adresse complète (optionnel)"
                  value={formAjout.adresse}
                  onChange={handleChangeAjout}
                  rows="3"
                />
              </div>

              <div className="form-group">
                <label>Classe </label>
                <div className="cours-selection-container">
                  {coursDisponiblesAjout.map((cours) => (
                    <div key={cours._id} className={`cours-chip ${formAjout.cours.includes(cours.nom) ? 'selected' : ''}`} onClick={() => handleSelectCoursAjout(cours.nom)}>
                      <span className="cours-nom">{cours.nom}</span>
                      {formAjout.cours.includes(cours.nom) && <span className="cours-check">✓</span>}
                    </div>
                  ))}
                </div>
                <small>Sélectionnez les classes correspondant au niveau {formAjout.niveau}</small>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Image</label>
                  <input
                    type="file"
                    name="image"
                    accept="image/*"
                    onChange={handleImageChangeAjout}
                  />
                </div>

                <div className="form-group checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="transport"
                      checked={formAjout.transport === true}
                      onChange={handleChangeAjout}
                    />
                    Transport scolaire
                    <span style={{marginLeft: '10px', fontSize: '12px', color: '#666'}}>
                      (Actuel: {formAjout.transport ? 'Oui' : 'Non'})
                    </span>
                  </label>
                </div>
                <div className="form-group checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="actif"
                      checked={formAjout.actif === true}
                      onChange={handleChangeAjout}
                    />
                    Étudiant actif
                    <span style={{marginLeft: '10px', fontSize: '12px', color: '#666'}}>
                      (Actuel: {formAjout.actif ? 'Oui' : 'Non'})
                    </span>
                  </label>
                </div>
              </div>

              {/* LES CHAMPS FINANCIERS SONT CACHÉS ICI */}

              <div className="form-row">
                <div className="form-group">
                  <label>Mensualité nette (DH)</label>

    <input
      name="mensualite"
      required
      type="number"
      min="0.01"
      max="99999999"
      step="0.01"
      value={formAjout.mensualite ?? ''}
      onChange={handleChangeAjout}
    />

    <label>Année Scolaire *</label>
                  <input
                    type="text"
                    name="anneeScolaire"
                    placeholder="ex: 2026/2027"
                    value={formAjout.anneeScolaire}
                    onChange={handleChangeAjout}
                    required
                    pattern="\d{4}/\d{4}"
                    title="Format attendu: YYYY/YYYY"
                  />
                </div>
              </div>

              {messageAjout && (
                <div className={`message-ajout ${messageAjout.includes('✅') ? 'success' : 'error'}`}>
                  {messageAjout}
                </div>
              )}

              <div className="modal-actions">
                <button type="button" onClick={closeModal} className="btn-annuler">
                  Annuler
                </button>
                <button type="submit" disabled={loadingAjout} className="btn-enregistrer">
                  {loadingAjout ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de modification d'étudiant - CHAMPS FINANCIERS CACHÉS */}
      {showEditModal && etudiantAModifier && (
        <div className="modal-overlay" onClick={closeEditModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Modifier l'étudiant</h3>
              <button className="btn-fermer-modal" onClick={closeEditModal}>×</button>
            </div>
            
            <form onSubmit={handleSubmitModifier} className="form-ajout-etudiant">
              <div className="form-row">
                <div className="form-group">
                  <label>Nom Complet *</label>
                  <input
                    type="text"
                    name="nomComplet"
                    placeholder="Nom complet"
                    value={formModifier.nomComplet}
                    onChange={handleChangeModifier}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Genre *</label>
                  <select name="genre" value={formModifier.genre} onChange={handleChangeModifier}>
                    <option value="Homme">Homme</option>
                    <option value="Femme">Femme</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Date de Naissance *</label>
                  <input
                    type="date"
                    name="dateNaissance"
                    value={formModifier.dateNaissance}
                    onChange={handleChangeModifier}
                  />
                </div>

                <div className="form-group">
                  <label>Lieu de Naissance *</label>
                  <input
                    type="text"
                    name="lieuNaissance"
                    placeholder="Lieu de naissance"
                    value={formModifier.lieuNaissance}
                    onChange={handleChangeModifier}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Nationalité *</label>
                  <select
                    name="nationalite"
                    value={formModifier.nationalite}
                    onChange={handleChangeModifier}
                  >
                    <option value="">Sélectionner un pays...</option>
                    {countriesList.map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Niveau *</label>
                  <select name="niveau" value={formModifier.niveau} onChange={handleChangeModifier}>
                    {niveauxDisponibles.map(niveau => (
                      <option key={niveau} value={niveau}>{niveau}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Nom Complet du Père *</label>
                  <input
                    type="text"
                    name="nomCompletPere"
                    placeholder="Nom complet du père"
                    value={formModifier.nomCompletPere}
                    onChange={handleChangeModifier}
                  />
                </div>

                <div className="form-group">
                  <label>Nom Complet de la Mère *</label>
                  <input
                    type="text"
                    name="nomCompletMere"
                    placeholder="Nom complet de la mère"
                    value={formModifier.nomCompletMere}
                    onChange={handleChangeModifier}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Travail du Père</label>
                  <input
                    type="text"
                    name="travailPere"
                    placeholder="Profession du père"
                    value={formModifier.travailPere}
                    onChange={handleChangeModifier}
                  />
                </div>

                <div className="form-group">
                  <label>Travail de la Mère</label>
                  <input
                    type="text"
                    name="travailMere"
                    placeholder="Profession de la mère"
                    value={formModifier.travailMere}
                    onChange={handleChangeModifier}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Téléphone Père</label>
                  <input
                    type="text"
                    name="telephonePere"
                    placeholder="Téléphone du père"
                    value={formModifier.telephonePere}
                    onChange={handleChangeModifier}
                  />
                </div>

                <div className="form-group">
                  <label>Téléphone Mère</label>
                  <input
                    type="text"
                    name="telephoneMere"
                    placeholder="Téléphone de la mère"
                    value={formModifier.telephoneMere}
                    onChange={handleChangeModifier}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Téléphone Étudiant *</label>
                  <input
                    type="text"
                    name="telephoneEtudiant"
                    placeholder="Téléphone de l'étudiant"
                    value={formModifier.telephoneEtudiant}
                    onChange={handleChangeModifier}
                  />
                </div>

                <div className="form-group">
                  <label>Code Massar *</label>
                  <input
                    type="text"
                    name="codeMassar"
                    placeholder="Code Massar"
                    value={formModifier.codeMassar}
                    onChange={handleChangeModifier}
                  />
                </div>
                <div className="form-group">
                  <label>CIN</label>
                  <input
                    type="text"
                    name="cin"
                    placeholder="CIN"
                    value={formModifier.cin}
                    onChange={handleChangeModifier}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Email *</label>
                  <input
                    type="email"
                    name="email"
                    placeholder="Email"
                    value={formModifier.email}
                    onChange={handleChangeModifier}
                  />
                </div>

                <div className="form-group">
                  <label>Nouveau Mot de Passe</label>
                  <input
                    type="password"
                    name="motDePasse"
                    placeholder="Laisser vide pour garder l'ancien"
                    value={formModifier.motDePasse}
                    onChange={handleChangeModifier}
                    minLength="6"
                  />
                  <small style={{color: '#666', fontSize: '12px'}}>
                    Laisser vide pour conserver le mot de passe actuel
                  </small>
                </div>
              </div>

              <div className="form-group">
                <label>Adresse</label>
                <textarea
                  name="adresse"
                  placeholder="Adresse complète"
                  value={formModifier.adresse}
                  onChange={handleChangeModifier}
                  rows="3"
                />
              </div>

              <div className="form-group">
                <label>Classe</label>
                <div className="cours-selection-container">
                  {coursDisponiblesModifier.map((cours) => (
                    <div key={cours._id} className={`cours-chip ${formModifier.cours.includes(cours.nom) ? 'selected' : ''}`} onClick={() => handleSelectCoursModifier(cours.nom)}>
                      <span className="cours-nom">{cours.nom}</span>
                      {formModifier.cours.includes(cours.nom) && <span className="cours-check">✓</span>}
                    </div>
                  ))}
                </div>
                <small>Sélectionnez les classes correspondant au niveau {formModifier.niveau}</small>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Image</label>
                  <input
                    type="file"
                    name="image"
                    accept="image/*"
                    onChange={handleImageChangeModifier}
                  />
                  {etudiantAModifier.image && (
                    <div className="image-actuelle">
                      <small>Image actuelle :</small>
                      <img 
                        src={`${etudiantAModifier.image}`} 
                        alt="Image actuelle" 
                        className="image-preview"
                        style={{width: '50px', height: '50px', objectFit: 'cover', borderRadius: '4px'}}
                      />
                    </div>
                  )}
                </div>

                <div className="form-group checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="transport"
                      checked={formModifier.transport === true}
                      onChange={handleChangeModifier}
                    />
                    Transport scolaire
                    <span style={{marginLeft: '10px', fontSize: '12px', color: '#666'}}>
                      (Actuel: {formModifier.transport ? 'Oui' : 'Non'})
                    </span>
                  </label>
                </div>
                <div className="form-group checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="actif"
                      checked={formModifier.actif === true}
                      onChange={handleChangeModifier}
                    />
                    Étudiant actif
                    <span style={{marginLeft: '10px', fontSize: '12px', color: '#666'}}>
                      (Actuel: {formModifier.actif ? 'Oui' : 'Non'})
                    </span>
                  </label>
                </div>
              </div>

              {/* LES CHAMPS FINANCIERS SONT CACHÉS ICI AUSSI */}

              <div className="form-group">
                <label>Année Scolaire *</label>
                <input
                  type="text"
                  name="anneeScolaire"
                  placeholder="ex: 2026/2027"
                  value={formModifier.anneeScolaire}
                  onChange={handleChangeModifier}
                  required
                  pattern="\d{4}/\d{4}"
                  title="Format attendu: YYYY/YYYY"
                />
              </div>

              {messageModifier && (
                <div className={`message-ajout ${messageModifier.includes('✅') ? 'success' : 'error'}`}>
                  {messageModifier}
                </div>
              )}

              <div className="modal-actions">
                <button type="button" onClick={closeEditModal} className="btn-annuler">
                  Annuler
                </button>
                <button type="submit" disabled={loadingModifier} className="btn-enregistrer">
                  {loadingModifier ? 'Modification...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de visualisation d'étudiant - VERSION CORRIGÉE */}
      {showViewModal && etudiantSelectionne && (
        <div className="modal-overlay" onClick={closeViewModal}>
          <div className="modal-content modal-view" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Informations de l'étudiant</h3>
              <button className="btn-fermer-modal" onClick={closeViewModal}>
                <X size={20} />
              </button>
            </div>
            
            <div className="etudiant-details">
              <div className="etudiant-header">
                <div className="etudiant-image-section">
                  {etudiantSelectionne.image ? (
                    <img 
                      src={`${etudiantSelectionne.image}`} 
                      alt="Photo de l'étudiant" 
                      className="etudiant-image-large"
                    />
                  ) : (
                    <div className="etudiant-image-placeholder">
                      <User size={48} />
                    </div>
                  )}
                </div>
                <div className="etudiant-info-principal">
                  <h2>{etudiantSelectionne.nomComplet}</h2>
                  <div className="statut-badge">
                    <span className={`badge ${etudiantSelectionne.actif ? 'actif' : 'inactif'}`}>
                      {etudiantSelectionne.actif ? (
                        <><CheckCircle size={16} className="inline mr-1" /> Actif</>
                      ) : (
                        <><XCircle size={16} className="inline mr-1" /> Inactif</>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="etudiant-info-grid">
                {/* ✅ INFORMATIONS DE BASE */}
                <div className="info-card">
                  <div className="info-label">Genre</div>
                  <div className="info-value">
                    <User size={16} className="inline mr-1" /> {etudiantSelectionne.genre}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Niveau</div>
                  <div className="info-value">
                    <GraduationCap size={16} className="inline mr-1" /> {etudiantSelectionne.niveau || 'Non défini'}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Date de Naissance</div>
                  <div className="info-value">
                    <Calendar size={16} className="inline mr-1" /> {formatDate(etudiantSelectionne.dateNaissance)}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Âge</div>
                  <div className="info-value">
                    <Cake size={16} className="inline mr-1" /> {calculerAge(etudiantSelectionne.dateNaissance)} ans
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Lieu de Naissance</div>
                  <div className="info-value">
                    <MapPin size={16} className="inline mr-1" /> {etudiantSelectionne.lieuNaissance || 'Non spécifié'}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Nationalité</div>
                  <div className="info-value">{etudiantSelectionne.nationalite || 'Non spécifiée'}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Téléphone Étudiant</div>
                  <div className="info-value">
                    <Phone size={16} className="inline mr-1" /> {etudiantSelectionne.telephoneEtudiant}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Code Massar</div>
                  <div className="info-value">{etudiantSelectionne.codeMassar}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">CIN</div>
                  <div className="info-value">{etudiantSelectionne.cin || 'Non spécifié'}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Email</div>
                  <div className="info-value">
                    <Mail size={16} className="inline mr-1" /> {etudiantSelectionne.email}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Année Scolaire</div>
                  <div className="info-value">{etudiantSelectionne.anneeScolaire || 'Non définie'}</div>
                </div>

                {/* ✅ INFORMATIONS PARENTS */}
                <div className="info-card">
                  <div className="info-label">Nom du Père</div>
                  <div className="info-value">{etudiantSelectionne.nomCompletPere || 'Non spécifié'}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Nom de la Mère</div>
                  <div className="info-value">{etudiantSelectionne.nomCompletMere || 'Non spécifié'}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Travail du Père</div>
                  <div className="info-value">{etudiantSelectionne.travailPere || 'Non spécifié'}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Travail de la Mère</div>
                  <div className="info-value">{etudiantSelectionne.travailMere || 'Non spécifié'}</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Téléphone Père</div>
                  <div className="info-value">
                    <Phone size={16} className="inline mr-1" /> 
                    {etudiantSelectionne.telephonePere || 'Non spécifié'}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Téléphone Mère</div>
                  <div className="info-value">
                    <Phone size={16} className="inline mr-1" /> 
                    {etudiantSelectionne.telephoneMere || 'Non spécifié'}
                  </div>
                </div>

                {/* ✅ INFORMATIONS SUPPLÉMENTAIRES */}
                <div className="info-card">
                  <div className="info-label">Transport Scolaire</div>
                  <div className="info-value">
                    {etudiantSelectionne.transport ? '✅ Oui' : '❌ Non'}
                  </div>
                </div>

                {/* LES CHAMPS FINANCIERS SONT CACHÉS ICI AUSSI DANS LA VUE */}
                {/* 
                <div className="info-card">
                  <div className="info-label">Prix Total</div>
                  <div className="info-value">{etudiantSelectionne.prixTotal || 0} DH</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Statut Paiement</div>
                  <div className="info-value">
                    {etudiantSelectionne.paye ? '✅ Payé' : '❌ Non payé'}
                  </div>
                </div>

                <div className="info-card">
                  <div className="info-label">Pourcentage Bourse</div>
                  <div className="info-value">{etudiantSelectionne.pourcentageBourse || 0}%</div>
                </div>

                <div className="info-card">
                  <div className="info-label">Type Paiement</div>
                  <div className="info-value">{etudiantSelectionne.typePaiement || 'Cash'}</div>
                </div>
                */}

                {/* ✅ ADRESSE */}
                <div className="info-card full-width">
                  <div className="info-label">Adresse</div>
                  <div className="info-value">
                    <MapPin size={16} className="inline mr-1" /> 
                    {etudiantSelectionne.adresse || 'Non spécifiée'}
                  </div>
                </div>
              </div>

              <div className="cours-section">
                <h4>
                  <BookOpen size={20} className="inline mr-2" /> Classes Inscrites
                </h4>
                <div className="cours-badges">
                  {(Array.isArray(etudiantSelectionne.cours) && etudiantSelectionne.cours.length > 0) ? (
                    etudiantSelectionne.cours.map((cours, index) => (
                      <span key={index} className="cours-badge">{cours}</span>
                    ))
                  ) : (
                    <span className="no-cours">Aucune classe inscrite</span>
                  )}
                </div>
              </div>

              <div className="modal-actions">
                <button 
                  onClick={() => {
                    closeViewModal();
                    openEditModal(etudiantSelectionne);
                  }}
                  className="btn-modifier-depuis-view"
                >
                  <Edit size={16} className="inline mr-1" /> Modifier
                </button>
                <button onClick={closeViewModal} className="btn-fermer">
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal d'authentification avant export */}
      {showExportAuthModal && (
        <div className="modal-overlay" onClick={() => setShowExportAuthModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Authentification requise</h3>
              <button className="btn-fermer-modal" onClick={() => setShowExportAuthModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmitExportAuth} className="form-export-auth">
              <div className="form-group">
                <label>Mot de passe</label>
                <input
                  type="password"
                  value={exportPassword}
                  onChange={(e) => setExportPassword(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              {exportAuthError && <div className="message-ajout error" style={{marginTop: '8px'}}>{exportAuthError}</div>}
              <div className="modal-actions" style={{marginTop: '12px', display: 'flex', gap: '8px', justifyContent: 'flex-end'}}>
                <button type="button" onClick={() => setShowExportAuthModal(false)} className="btn-annuler">Annuler</button>
                <button type="submit" className="btn-enregistrer">Valider</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal d'authentification pour accéder aux Archives */}
      {showArchivesAuthModal && (
        <div className="modal-overlay" onClick={closeArchivesAuth}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Accès aux Archives</h3>
              <button className="btn-fermer-modal" onClick={closeArchivesAuth}>×</button>
            </div>
            <form onSubmit={handleSubmitArchivesAuth} className="form-export-auth">
              <div className="form-group">
                <label>Mot de passe</label>
                <input
                  type="password"
                  value={archivesPassword}
                  onChange={(e) => setArchivesPassword(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              {archivesAuthError && <div className="message-ajout error" style={{marginTop: '8px'}}>{archivesAuthError}</div>}
              <div className="modal-actions" style={{marginTop: '12px', display: 'flex', gap: '8px', justifyContent: 'flex-end'}}>
                <button type="button" onClick={closeArchivesAuth} className="btn-annuler">Annuler</button>
                <button type="submit" className="btn-enregistrer">Valider</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal d'export Excel */}
      {showExportModal && (
        <ExportEtudiants 
          etudiants={etudiantsFiltres}
          onClose={() => {
            setShowExportModal(false);
            setExportPassword('');
            setExportAuthError('');
          }}
        />
      )}
      
      {showRapportModal && (
        <RapportNotificationModal 
          show={showRapportModal}
          onClose={() => {
            console.log('🔴 Fermeture du modal');
            setShowRapportModal(false);
          }} 
        />
      )}

      {/* Modal de suppression d'étudiant */}
      {showDeleteModal && etudiantASupprimer && (
        <div className="modal-overlay" onClick={closeDeleteModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{maxWidth: '400px'}}>
            <div className="modal-header">
              <h3>⚠️ Confirmer la suppression</h3>
              <button className="btn-fermer-modal" onClick={closeDeleteModal}>×</button>
            </div>
            
            <form onSubmit={handleConfirmDelete} className="form-delete-etudiant">
              <div style={{marginBottom: '16px', color: '#333'}}>
                <p style={{marginBottom: '12px'}}>
                  <strong>Êtes-vous sûr de vouloir supprimer cet étudiant ?</strong>
                </p>
                <div style={{
                  background: '#fef2f2',
                  border: '1px solid #fca5a5',
                  padding: '12px',
                  borderRadius: '6px',
                  marginBottom: '12px'
                }}>
                  <p style={{margin: '0', fontSize: '14px'}}>
                    <strong>Étudiant:</strong> {etudiantASupprimer.nomComplet}
                  </p>
                  <p style={{margin: '4px 0 0 0', fontSize: '14px', color: '#666'}}>
                    <strong>Email:</strong> {etudiantASupprimer.email}
                  </p>
                </div>
                <p style={{fontSize: '12px', color: '#666', marginBottom: '12px'}}>
                  Cette action est irréversible. Entrez le code de confirmation pour continuer.
                </p>
              </div>

              <div className="form-group" style={{marginBottom: '12px'}}>
                <label style={{display: 'block', marginBottom: '6px', fontWeight: 'bold'}}>
                  Code de suppression
                </label>
                <input
                  type="password"
                  value={deleteCode}
                  onChange={(e) => setDeleteCode(e.target.value)}
                  placeholder="Entrez le code..."
                  required
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    fontSize: '14px',
                    boxSizing: 'border-box'
                  }}
                />
                <small style={{display: 'block', marginTop: '4px', color: '#999'}}>
                  Entrez le code secret pour confirmer la suppression
                </small>
              </div>

              {deleteError && (
                <div className="message-ajout error" style={{marginBottom: '12px'}}>
                  {deleteError}
                </div>
              )}

              <div className="modal-actions" style={{display: 'flex', gap: '8px', justifyContent: 'flex-end'}}>
                <button 
                  type="button" 
                  onClick={closeDeleteModal} 
                  className="btn-annuler"
                  style={{
                    background: '#e5e7eb',
                    color: '#333',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px'
                  }}
                >
                  Annuler
                </button>
                <button 
                  type="submit" 
                  className="btn-enregistrer"
                  style={{
                    background: '#dc2626',
                    color: 'white',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: 'bold'
                  }}
                >
                  Supprimer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <EtudiantsArchives 
        show={showArchivesModal}
        onClose={() => setShowArchivesModal(false)}
      />
    </div>
  );
};

export default ListeEtudiants;
