import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';
import { Users, BookOpen, Calendar, UserX, TrendingUp, Award, Clock, Activity, AlertTriangle, User, X } from 'lucide-react';
import './AdminDashboard.css';
import SidebarProf from '../components/SidebarProf';
import { useNavigate } from 'react-router-dom';
import HeaderProf from '../components/Headerprof';
import ModalMessageRapport from '../components/ModalMessageRapport';
import { clearAppCache } from '../utils/clearCache';

const ProfesseurDashboard = () => {


  const navigate = useNavigate();

  const [stats, setStats] = useState({
    days: [],
    totalCours: 0,
    totalEtudiants: 0
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [
    showRapportModal,
    setShowRapportModal
  ] = useState(true);

  const closeRapportModal = () =>
    setShowRapportModal(false);

  const handleLogout = () => {

    localStorage.removeItem('token');
    localStorage.removeItem('role');

    sessionStorage.clear();

    clearAppCache();

    navigate('/login', {
      replace: true
    });
  };

  const [attempt, retry] =
    React.useReducer(x => x + 1, 0);

  // Retour sur application ou connexion rétablie

  useEffect(() => {

    const resume = () => {
      if (!document.hidden) retry();
    };

    document.addEventListener(
      'visibilitychange',
      resume
    );

    window.addEventListener(
      'online',
      resume
    );

    return () => {

      document.removeEventListener(
        'visibilitychange',
        resume
      );

      window.removeEventListener(
        'online',
        resume
      );
    };

  }, []);

  // Chargement sécurisé du dashboard

  useEffect(() => {

    const token = localStorage.getItem('token');

    if (
      !token ||
      localStorage.getItem('role') !== 'prof'
    ) {
      navigate('/login', {
        replace: true
      });

      return;
    }

    let active = true;

    const ctl = new AbortController();

    const timer = setTimeout(
      () => ctl.abort(),
      20000
    );

    async function load() {

      setLoading(true);
      setError('');

      try {

        const r = await fetch(
          '/api/professeur/resume-mobile',
          {
            headers: {
              Authorization: 'Bearer ' + token
            },

            cache: 'no-store',

            signal: ctl.signal
          }
        );

        const data = await r.json()
          .catch(() => null);

        if (!active) return;

        if (
          localStorage.getItem('token') !== token
        ) {
          return retry();
        }

        // Session expirée

        if (
          r.status === 401 ||
          data?.code === 'SESSION_EXPIRED'
        ) {

          localStorage.removeItem('token');
          localStorage.removeItem('role');

          navigate('/login', {
            replace: true
          });

          return;
        }

        // Erreur serveur

        if (
          !r.ok ||
          !Array.isArray(data?.days)
        ) {
          throw Error(
            data?.message ||
            'Service indisponible HTTP ' + r.status
          );
        }

        setStats(data);

      } catch (e) {

        if (active) {

          setError(
            ctl.signal.aborted
              ? 'Connexion lente. Veuillez réessayer.'
              : e.message
          );
        }

      } finally {

        clearTimeout(timer);

        if (active) setLoading(false);
      }
    }

    load();

    return () => {

      active = false;

      clearTimeout(timer);

      ctl.abort();
    };

  }, [navigate, attempt]);

  // Statistiques

  const {
    days,
    totalCours,
    totalEtudiants
  } = stats;

  const totalPresences = days.reduce(
    (s, d) => s + d.n,
    0
  );

  const presents = days.reduce(
    (s, d) => s + d.p,
    0
  );

  const tauxPresenceGlobal =
    totalPresences
      ? Math.round(
          100 * presents / totalPresences
        )
      : 0;

  const presenceData = [
    {
      name: 'Présents',
      value: presents,
      color: '#22c55e'
    },
    {
      name: 'Absents',
      value: totalPresences - presents,
      color: '#ef4444'
    }
  ];

  // Statistiques des 7 derniers jours

  const opts = {
    timeZone: 'Africa/Casablanca'
  };

  const today = new Date()
    .toLocaleDateString('sv-SE', opts);

  const tendanceData = Array.from(
    { length: 7 },
    (_, i) => {

      const date = new Date(
        today + 'T12:00:00Z'
      );

      date.setUTCDate(
        date.getUTCDate() + i - 6
      );

      const row = days.find(
        d => d._id ===
          date.toISOString().slice(0, 10)
      );

      return {

        jour: date.toLocaleDateString(
          'fr-FR',
          {
            ...opts,
            weekday: 'short'
          }
        ),

        presence: row?.n
          ? Math.round(100 * row.p / row.n)
          : 0
      };
    }
  );

  const StatCard = ({ title, value, icon: Icon, colorClass, subtitle }) => (
    <div className={`stat-card ${colorClass}`}>
      <div className="stat-card-content">
        <div className="stat-card-info">
          <p className="stat-card-title">{title}</p>
          <p className="stat-card-value">{value || 0}</p>
          {subtitle && (
            <p className="stat-card-subtitle">{subtitle}</p>
          )}
        </div>
        <div className="stat-card-icon">
          <Icon />
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-content">
          <div className="loading-spinner"></div>
          <p className="loading-text">Chargement des données...</p>
          <p className="loading-subtext">Récupération des informations professeur</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-container">
        <div className="error-content">
          <AlertTriangle className="error-icon" />
          <h2 className="error-title">Erreur de Connexion</h2>
          <p className="error-message">{error}</p>
          <div className="error-actions">
            <button 
              onClick={() => retry()}
              className="error-btn primary"
            >
              Réessayer
            </button>
            <button 
              onClick={handleLogout}
              className="error-btn secondary"
            >
              Se reconnecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard" style={{
      background: 'linear-gradient(135deg, #EBF8FF 0%, #E0F2FE 100%)'
    }}>
      <HeaderProf />

      {/* Modal Info Rapports - S'affiche immédiatement */}
      <ModalMessageRapport 
        isOpen={showRapportModal} 
        onClose={closeRapportModal} 
      />

      <SidebarProf onLogout={handleLogout} />
      
      <div className="dashboard-header">
        <div
          className="dashboard-header-content"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div className="dashboard-title-section" style={{ textAlign: 'center' }}>
          </div>
        </div>
      </div>

      <div 
        className="dashboard-container"
        style={{
          background: 'linear-gradient(135deg, #EBF8FF 0%, #E0F2FE 100%)'
        }}
      >
        <div className="dashboard-content">
          {/* Cartes de statistiques principales */}
          <div className="stats-grid">
            <StatCard
              title="Classe Actifs"
              value={totalCours}
              icon={BookOpen}
              colorClass="green"
              subtitle="En cours"
            />
            <StatCard
              title="Séances"
              value={totalPresences}
              icon={Calendar}
              colorClass="purple"
              subtitle="Enregistrées"
            />
            <StatCard
              title="Taux de Présence"
              value={`${tauxPresenceGlobal}%`}
              icon={Activity}
              colorClass="indigo"
              subtitle="Moyenne globale"
            />
          </div>

          {/* Graphique de présence */}
          <div className="chart-card">
            <div className="chart-header">
              <Activity />
              <h3>Répartition des Présences</h3>
            </div>
            {presenceData.some(p => p.value > 0) ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={presenceData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {presenceData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="chart-empty">
                <Activity />
                <div>
                  <h4>Aucune présence enregistrée</h4>
                  <p>Commencez à enregistrer les présences</p>
                </div>
              </div>
            )}
          </div>

          {/* Tendance de présence */}
          <div className="chart-card">
            <div className="chart-header">
              <TrendingUp />
              <h3>Tendance de Présence (7 derniers jours)</h3>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={tendanceData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="jour" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="presence" 
                  stroke="#8b5cf6" 
                  strokeWidth={3}
                  dot={{ fill: '#8b5cf6', strokeWidth: 2, r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Résumé avec données réelles */}
          <div className="summary-card">
            <h3 className="summary-header">
              📊 Résumé en Temps Réel
            </h3>
            <div className="summary-grid">
              <div className="summary-item blue">
                <p className="summary-item-label">Étudiants par classe</p>
                <p className="summary-item-value">
                  {totalCours ? Math.round(totalEtudiants / totalCours) : 0}
                </p>
                <p className="summary-item-detail">
                  {totalEtudiants} étudiants / {totalCours} classe
                </p>
              </div>
              <div className="summary-item green">
                <p className="summary-item-label">Présences Moyennes</p>
                <p className="summary-item-value">
                  {totalEtudiants ? Math.round(totalPresences / totalEtudiants) : 0}
                </p>
                <p className="summary-item-detail">
                  Par étudiant
                </p>
              </div>
              <div className="summary-item purple">
                <p className="summary-item-label">Taux de Réussite</p>
                <p className="summary-item-value">
                  {tauxPresenceGlobal}%
                </p>
                <p className="summary-item-detail">
                  Basé sur les présences
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfesseurDashboard;
