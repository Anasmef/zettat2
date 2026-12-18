import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { 
  User, Phone, Mail, MapPin, Calendar, CreditCard, 
  Book, CheckCircle, XCircle, Truck, School, 
  Award, Home, Loader, AlertCircle, Globe
} from 'lucide-react';

const EtudiantPublic = () => {
  const { id } = useParams();
  const [etudiant, setEtudiant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchEtudiant();
  }, [id]);

  const fetchEtudiant = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(`/api/etudiants/public/${id}`);

      if (!response.ok) {
        throw new Error('Étudiant non trouvé');
      }

      const data = await response.json();
      setEtudiant(data);
    } catch (err) {
      setError(err.message || 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return 'Non renseigné';
    return new Date(date).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  };

  const InfoItem = ({ icon: Icon, label, value, highlight }) => (
    <div style={styles.infoItem}>
      <div style={styles.infoItemHeader}>
        <Icon size={16} color="#6b7280" />
        <span style={styles.infoLabel}>{label}</span>
      </div>
      <span style={highlight ? styles.infoValueHighlight : styles.infoValue}>
        {value || 'Non renseigné'}
      </span>
    </div>
  );

  const StatusBadge = ({ active, label }) => (
    <div style={{
      ...styles.statusBadge,
      backgroundColor: active ? '#dcfce7' : '#fee2e2',
      color: active ? '#166534' : '#991b1b',
      border: `2px solid ${active ? '#86efac' : '#fecaca'}`
    }}>
      {active ? <CheckCircle size={16} /> : <XCircle size={16} />}
      <span>{label}</span>
    </div>
  );

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.loadingCard}>
          <Loader size={48} color="#dc2626" style={{ animation: 'spin 1s linear infinite' }} />
          <h2 style={styles.loadingTitle}>Chargement...</h2>
          <p style={styles.loadingText}>Récupération des informations de l'étudiant</p>
        </div>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.errorContainer}>
        <div style={styles.errorCard}>
          <XCircle size={60} color="#dc2626" />
          <h2 style={styles.errorTitle}>Erreur</h2>
          <p style={styles.errorText}>{error}</p>
        </div>
      </div>
    );
  }

  if (!etudiant) {
    return (
      <div style={styles.errorContainer}>
        <div style={styles.errorCard}>
          <User size={60} color="#9ca3af" />
          <h2 style={styles.errorTitle}>Étudiant non trouvé</h2>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {/* En-tête avec logo de l'école */}
      <div style={styles.header}>
        <div style={styles.headerContent}>
          <div style={styles.schoolLogo}>
            <img 
              src="/images/alfredkastler-removebg-preview.png" 
              alt="Alfred Kastler Logo" 
              style={styles.logoImage}
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.nextSibling.style.display = 'flex';
              }}
            />
            <div style={styles.logoFallback}>
              <School size={32} color="#dc2626" />
            </div>
          </div>
          <div style={styles.headerText}>
            <h1 style={styles.headerTitle}>ALFRED KASTLER</h1>
            <p style={styles.headerSubtitle}>Carte d'Étudiant Numérique</p>
          </div>
        </div>
      </div>

      <div style={styles.content}>
        <div style={styles.card}>
          {/* En-tête étudiant */}
          <div style={styles.studentHeader}>
            <div style={styles.studentAvatar}>
              {etudiant.image ? (
                <img src={etudiant.image} alt={etudiant.nomComplet} style={styles.avatarImage} />
              ) : (
                <User size={50} color="white" strokeWidth={2} />
              )}
            </div>
            <div style={styles.studentInfo}>
              <h2 style={styles.studentName}>{etudiant.nomComplet}</h2>
              <div style={styles.badgeRow}>
                {etudiant.niveau && (
                  <span style={styles.levelBadge}>{etudiant.niveau}</span>
                )}
                {etudiant.anneeScolaire && (
                  <span style={styles.yearBadge}>{etudiant.anneeScolaire}</span>
                )}
              </div>
            </div>
          </div>

          {/* Statuts */}
          <div style={styles.statusSection}>
            <StatusBadge active={etudiant.autorise} label="Autorisé de sortir" />
            <StatusBadge active={etudiant.actif} label="Actif" />
            {etudiant.transport && (
              <div style={styles.transportBadge}>
                <Truck size={16} />
                <span>Transport</span>
              </div>
            )}
          </div>

          
  <details
    style={{
      ...styles.section,
      background: '#ffffff',
      borderRadius: '16px',
      padding: '18px',
      marginBottom: '18px',
      border: '1px solid #e2e8f0'
    }}
    open
  >

    <summary
      style={{
        cursor: 'pointer',
        fontWeight: 700,
        fontSize: '17px',
        color: '#b91c1c',
        padding: '8px 0'
      }}
    >
      Suivi des mensualités
    </summary>

    {etudiant.mois?.length ? (

      etudiant.mois.map(m => (

        <div
          key={m.mois}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            padding: '14px 0',
            borderBottom: '1px solid #e5e7eb'
          }}
        >

          <span
            style={{
              textTransform: 'capitalize',
              color: '#1e293b',
              fontWeight: 600,
              fontSize: '14px'
            }}
          >
            {new Date(
              m.mois + '-15'
            ).toLocaleDateString(
              'fr-FR',
              {
                month: 'long',
                year: 'numeric'
              }
            )}
          </span>

          <span
            style={{
              background:
                m.statut === 'Payé'
                  ? '#dcfce7'
                  : '#ffedd5',

              color:
                m.statut === 'Payé'
                  ? '#166534'
                  : '#9a3412',

              padding: '6px 12px',
              borderRadius: '30px',
              fontSize: '13px',
              fontWeight: 700,
              whiteSpace: 'nowrap'
            }}
          >
            {m.statut === 'Payé'
              ? '🟢 Payé'
              : '🟠 En cours'}
          </span>

        </div>

      ))

    ) : (

      <p style={{
        color: '#64748b',
        padding: '12px 0'
      }}>
        Suivi en vérification auprès du secrétariat.
      </p>

    )}

  </details>
  
          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>
              <School size={20} /> Scolarité
            </h3>
            <div style={styles.infoGrid}>
              <InfoItem icon={Book} label="Niveau" value={etudiant.niveau} highlight />
              <InfoItem icon={Calendar} label="Année scolaire" value={etudiant.anneeScolaire || 'À vérifier'} />
              
            </div>
            {etudiant.cours && etudiant.cours.length > 0 && (
              <div style={styles.coursSection}>
                <span style={styles.coursLabel}>Cours inscrits:</span>
                <div style={styles.coursGrid}>
                  {etudiant.cours.map((cours, index) => (
                    <span key={index} style={styles.coursTag}>{cours}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          
          <div style={styles.schoolInfoSection}>
            <div style={styles.infoBox}>
              <School size={24} color="#dc2626" />
              <div>
                <h4 style={styles.infoBoxTitle}>Informations de Contact</h4>
                <p style={styles.infoBoxText}>Pour toute question ou assistance</p>
              </div>
            </div>

            <div style={styles.schoolContactGrid}>
              <div style={styles.schoolContactItem}>
                <School size={18} color="#dc2626" />
                <div>
                  <div style={styles.schoolContactLabel}>École</div>
                  <div style={styles.schoolContactValue}>ALFRED KASTLER</div>
                </div>
              </div>

              <div style={styles.schoolContactItem}>
                <Phone size={18} color="#dc2626" />
                <div>
                  <div style={styles.schoolContactLabel}>Téléphone</div>
                  <div style={styles.schoolContactValue}>+212 5 22 600 700</div>
                </div>
              </div>

              <div style={styles.schoolContactItem}>
                <Mail size={18} color="#dc2626" />
                <div>
                  <div style={styles.schoolContactLabel}>Email</div>
                  <div style={styles.schoolContactValue}>contact@kastler.ma</div>
                </div>
              </div>

              <div style={styles.schoolContactItem}>
                <Globe size={18} color="#dc2626" />
                <div>
                  <div style={styles.schoolContactLabel}>Site Web</div>
                  <div style={styles.schoolContactValue}>www.kastler.ma</div>
                </div>
              </div>

              <div style={styles.schoolContactItem}>
                <MapPin size={18} color="#dc2626" />
                <div>
                  <div style={styles.schoolContactLabel}>Adresse</div>
                  <div style={styles.schoolContactValue}>130, Bd Ali Yaàta, Hay Al Mohammadi, Casablanca</div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div style={styles.footer}>
            <School size={14} />
            <span>École Alfred Kastler - Carte valide pour l'année {etudiant.anneeScolaire || 'À vérifier'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// Styles
const styles = {
  container: {
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
  },

  header: {
    background: '#dc2626',
    padding: '24px 20px',
    boxShadow: '0 2px 8px rgba(220, 38, 38, 0.3)',
  },

  headerContent: {
    maxWidth: '800px',
    margin: '0 auto',
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
  },

  schoolLogo: {
    width: '60px',
    height: '60px',
    borderRadius: '12px', // ← arrondi ajouté
    backgroundColor: 'white',
    border: 'none',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
    position: 'relative',
  },

  logoImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    borderRadius: '12px' // ← assurer que l'image suit l'arrondi
  },

  logoFallback: {
    display: 'none',
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: 'white',
  },

  headerText: {
    flex: 1,
  },

  headerTitle: {
    fontSize: '24px',
    fontWeight: '900',
    color: '#ffffff',
    margin: '0 0 4px 0',
    letterSpacing: '2px',
    textTransform: 'uppercase',
  },

  headerSubtitle: {
    fontSize: '14px',
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.95)',
    margin: 0,
    letterSpacing: '1px',
  },

  content: {
    maxWidth: '800px',
    margin: '0 auto',
    padding: '20px',
  },

  card: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    overflow: 'hidden',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
    border: '1px solid #e5e7eb',
  },

  studentHeader: {
    background: '#dc2626',
    padding: '24px',
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
  },

  studentAvatar: {
    width: '90px',
    height: '115px',
    borderRadius: '12px',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '3px solid white',
    flexShrink: 0,
    overflow: 'hidden',
    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.2)',
  },

  avatarImage: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  },

  studentInfo: {
    flex: 1,
  },

  studentName: {
    fontSize: '24px',
    fontWeight: '700',
    color: 'white',
    margin: '0 0 10px 0',
    textTransform: 'uppercase',
    wordBreak: 'break-word',
  },

  badgeRow: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
  },

  levelBadge: {
    padding: '6px 12px',
    backgroundColor: 'white',
    borderRadius: '16px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#dc2626',
    border: '2px solid rgba(255, 255, 255, 0.3)',
  },

  yearBadge: {
    padding: '6px 12px',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: '16px',
    fontSize: '12px',
    fontWeight: '600',
    color: 'white',
    border: '2px solid rgba(255, 255, 255, 0.3)',
  },

  statusSection: {
    display: 'flex',
    gap: '10px',
    padding: '16px 24px',
    borderBottom: '1px solid #e5e7eb',
    flexWrap: 'wrap',
  },

  statusBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 12px',
    borderRadius: '16px',
    fontSize: '13px',
    fontWeight: '600',
  },

  transportBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 12px',
    backgroundColor: '#dbeafe',
    color: '#1e40af',
    borderRadius: '16px',
    fontSize: '13px',
    fontWeight: '600',
    border: '2px solid #93c5fd',
  },

  section: {
    padding: '20px 24px',
    borderBottom: '1px solid #e5e7eb',
  },

  sectionTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '16px',
    fontWeight: '700',
    color: '#dc2626',
    margin: '0 0 16px 0',
  },

  infoGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '14px',
  },

  infoItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },

  infoItemHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },

  infoLabel: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#9ca3af',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },

  infoValue: {
    fontSize: '14px',
    fontWeight: '600',
    color: '#1e293b',
    wordBreak: 'break-word',
  },

  infoValueHighlight: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#dc2626',
  },

  coursSection: {
    marginTop: '16px',
  },

  coursLabel: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#9ca3af',
    textTransform: 'uppercase',
    marginBottom: '8px',
    display: 'block',
  },

  coursGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },

  coursTag: {
    padding: '6px 12px',
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    borderRadius: '8px',
    fontSize: '12px',
    fontWeight: '500',
  },

  schoolInfoSection: {
    padding: '20px 24px',
    backgroundColor: '#f9fafb',
    borderTop: '3px solid #dc2626',
  },

  infoBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '16px',
    backgroundColor: '#e0f2fe',
    border: '2px solid #7dd3fc',
    borderRadius: '12px',
    marginBottom: '20px',
  },

  infoBoxTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#0c4a6e',
    margin: '0 0 4px 0',
  },

  infoBoxText: {
    fontSize: '12px',
    color: '#075985',
    margin: 0,
  },

  schoolContactGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '16px',
  },

  schoolContactItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    padding: '12px',
    backgroundColor: 'white',
    borderRadius: '8px',
    border: '1px solid #e5e7eb',
  },

  schoolContactLabel: {
    fontSize: '10px',
    fontWeight: '600',
    color: '#9ca3af',
    textTransform: 'uppercase',
    marginBottom: '2px',
  },

  schoolContactValue: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#1e293b',
    wordBreak: 'break-word',
  },

  footer: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '16px 24px',
    backgroundColor: '#dc2626',
    fontSize: '12px',
    color: 'white',
    fontStyle: 'italic',
  },

  loadingContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },

  loadingCard: {
    backgroundColor: 'white',
    borderRadius: '16px',
    padding: '40px',
    textAlign: 'center',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
  },

  loadingTitle: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#1e293b',
    margin: '16px 0 8px 0',
  },

  loadingText: {
    fontSize: '14px',
    color: '#64748b',
    margin: 0,
  },

  errorContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },

  errorCard: {
    backgroundColor: 'white',
    borderRadius: '16px',
    padding: '40px',
    textAlign: 'center',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
  },

  errorTitle: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#1e293b',
    margin: '16px 0 8px 0',
  },

  errorText: {
    fontSize: '16px',
    color: '#64748b',
    margin: 0,
  },
};

export default EtudiantPublic;