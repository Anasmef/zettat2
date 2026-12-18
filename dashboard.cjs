const fs = require('fs');

const files = [
  'backend/app.js',
  'frontend/src/pages/Login.js',
  'frontend/src/pages/ProfesseurDashboard.js'
];

const dir = 'backup-dashboard/';

const copy = i =>
  dir + files[i].split('/').pop();

// =====================================
// Restauration
// =====================================

if (process.argv[2] === 'rollback') {

  const old = files.map((_, i) =>
    fs.readFileSync(copy(i))
  );

  files.forEach((f, i) =>
    fs.writeFileSync(f, old[i])
  );

  console.log('Restored');

  process.exit();
}

let [a, l, d] = files.map(f =>
  fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n')
);

const url = '/api/professeur/resume-mobile';

const start = d.indexOf(
  '  const [etudiants,'
);

const end = d.indexOf(
  '  const StatCard'
);

// =====================================
// Vérification de compatibilité
// =====================================

if (
  start < 0 ||
  end < start ||
  a.includes(url) ||
  !a.includes('app.listen(PORT,') ||
  !l.includes('clearAppCache();') ||
  !l.includes('new FormData(event.currentTarget)')
) {
  throw Error('Version incompatible ou deja modifiee');
}

// =====================================
// BACKEND - Dashboard optimisé
// =====================================

a = a.replace('app.listen(PORT,', () => `

app.get(
  '${url}',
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

app.listen(PORT,`);

// =====================================
// LOGIN - Compatibilité PWA et iPhone
// =====================================

l = l.replace(
  "import { clearAppCache } from '../utils/clearCache';",
  "import { useNavigate } from 'react-router-dom';"
);

l = l.replace(
  '  useEffect(() => {',
  '  const go = useNavigate();\n  useEffect(() => {'
);

l = l.replace(
  'clearAppCache();',
  `
    const standalone =
      navigator.standalone ||
      window.matchMedia?.('(display-mode: standalone)').matches;

    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');

    if (standalone && role === 'prof' && token) {
      go('/professeur', { replace: true });
    }
  `
);

l = l.replace(
  '}, []);',
  '}, [go]);'
);

l = l.replace(
  '      setTimeout(() => {',
  `
      if (data.role === 'prof') {
        return go('/professeur', { replace: true });
      }

      setTimeout(() => {`
);

// =====================================
// FRONTEND - Dashboard professeur
// =====================================

d = d.slice(0, start) + `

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
          '${url}',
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

` + d.slice(end).replace(
  '() => window.location.reload()',
  '() => retry()'
);

// =====================================
// Validation syntaxique
// =====================================

const out = [a, l, d];

for (const s of out) {

  require('./frontend/node_modules/@babel/parser')
    .parse(s, {
      sourceType: 'unambiguous',
      plugins: ['jsx']
    });
}

// =====================================
// Application et sauvegarde
// =====================================

if (process.argv[2] === 'apply') {

  fs.mkdirSync(dir);

  files.forEach((f, i) =>
    fs.copyFileSync(f, copy(i))
  );

  files.forEach((f, i) =>
    fs.writeFileSync(f, out[i])
  );

  console.log('Backup created successfully');
  console.log('Backend dashboard updated');
  console.log('Login updated');
  console.log('Professeur dashboard updated');
  console.log('Applied successfully');

} else {

  console.log('Backend compatible');
  console.log('Login compatible');
  console.log('Dashboard compatible');
  console.log('Ready');
}