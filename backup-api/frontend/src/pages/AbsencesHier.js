import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Search, RefreshCw } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { clearAppCache } from '../utils/clearCache';

const API = 'http://localhost:5000/api';
const authHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const fmtJour = (j) => new Date(`${j}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: '2-digit' });

const STATUTS = {
  certificat_medical: 'Certificat médical remis',
  engagement_signe: 'Engagement signé',
  autre: 'Autre action'
};

const s = {
  page: { minHeight: '100vh', background: 'linear-gradient(135deg,#EBF8FF 0%,#E0F2FE 100%)', padding: 20, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  wrap: { maxWidth: 1000, margin: '0 auto' },
  card: { background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', boxShadow: '0 1px 3px rgba(0,0,0,.1)', marginBottom: 16 },
  btn: { padding: '8px 14px', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 500, background: '#4f46e5', color: '#fff' },
  btnGhost: { padding: '8px 14px', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14, background: '#fff', color: '#374151' },
  input: { width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, boxSizing: 'border-box' }
};

// Rouge = journée entière manquée, orange = absent seulement à certaines séances
const couleurs = (complete) => complete
  ? { fond: '#fef2f2', bord: '#dc2626', nom: '#991b1b' }
  : { fond: '#fffbeb', bord: '#d97706', nom: '#92400e' };

function CarteEleve({ groupe, onSave }) {
  const { etudiant, jours } = groupe;
  const [choisis, setChoisis] = useState(() => new Set(jours.map((j) => j.jour)));
  const [statut, setStatut] = useState('certificat_medical');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const complete = jours.some((j) => j.journeeComplete);
  const c = couleurs(complete);

  const basculer = (jour) => {
    const n = new Set(choisis);
    n.has(jour) ? n.delete(jour) : n.add(jour);
    setChoisis(n);
  };

  const valider = async () => {
    if (choisis.size === 0) return setErr('Cochez au moins un jour.');
    if (statut === 'autre' && !note.trim()) return setErr("Précisez l'action dans la note.");
    try {
      setBusy(true);
      setErr('');
      await onSave(etudiant._id, [...choisis], statut, note);
    } catch (e) {
      setErr(e.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  return (
    <div style={{ ...s.card, background: c.fond, borderLeft: `5px solid ${c.bord}`, padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: c.nom }}>{etudiant.nomComplet}</div>
          <div style={{ fontSize: 13, color: '#6b7280' }}>
            {(etudiant.cours || []).join(', ') || etudiant.niveau || '—'}
            {etudiant.telephonePere ? ` · Père : ${etudiant.telephonePere}` : ''}
            {etudiant.telephoneMere ? ` · Mère : ${etudiant.telephoneMere}` : ''}
          </div>
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: c.nom }}>
          {jours.length} jour(s) non traité(s)
        </div>
      </div>

      <div style={{ margin: '12px 0' }}>
        {jours.map((j) => (
          <label key={j.jour} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '4px 0', fontSize: 14 }}>
            <input type="checkbox" checked={choisis.has(j.jour)} onChange={() => basculer(j.jour)} />
            <span style={{ textTransform: 'capitalize' }}>{fmtJour(j.jour)}</span>
            {j.estHier && <span style={{ background: '#dc2626', color: '#fff', borderRadius: 10, padding: '1px 8px', fontSize: 11 }}>Hier</span>}
            <span style={{ color: '#6b7280' }}>
              {j.journeeComplete ? 'toute la journée' : `${j.seancesAbsentes}/${j.seancesTotal} séances`}
              {j.cours.length ? ` — ${j.cours.join(', ')}` : ''}
            </span>
          </label>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px,240px) 1fr auto', gap: 10, alignItems: 'center' }}>
        <select style={s.input} value={statut} onChange={(e) => setStatut(e.target.value)}>
          {Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input style={s.input} placeholder="Note (obligatoire pour « Autre action »)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button style={s.btn} disabled={busy} onClick={valider}>{busy ? '...' : 'Marquer comme traité'}</button>
      </div>
      {err && <p style={{ color: '#b91c1c', fontSize: 13, margin: '8px 0 0' }}>{err}</p>}
    </div>
  );
}

export default function AbsencesHier() {
  const [data, setData] = useState(null);
  const [jours, setJours] = useState(30);
  const [onglet, setOnglet] = useState('attente');
  const [recherche, setRecherche] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const charger = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await axios.get(`${API}/absences/a-traiter`, { ...authHeaders(), params: { jours } });
      setData(res.data);
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  }, [jours]);

  useEffect(() => { charger(); }, [charger]);

  const handleLogout = async () => {
    localStorage.removeItem('token');
    sessionStorage.clear();
    await clearAppCache();
    window.location.href = '/login';
  };

  const sauver = async (etudiantId, dates, statut, note) => {
    await axios.put(`${API}/absences/traiter`, { etudiantId, dates, statut, note }, authHeaders());
    await charger();
  };

  const annuler = async (item) => {
    if (!window.confirm('Remettre cette absence « à traiter » ?')) return;
    await axios.put(`${API}/absences/traiter`,
      { etudiantId: item.etudiant._id, dates: [item.jour], statut: 'a_traiter' }, authHeaders());
    charger();
  };

  const q = recherche.trim().toLowerCase();
  const filtre = (arr) => arr.filter((i) => !q || i.etudiant.nomComplet.toLowerCase().includes(q));

  const groupes = useMemo(() => {
    const m = new Map();
    filtre(data?.enAttente || []).forEach((i) => {
      const k = i.etudiant._id;
      if (!m.has(k)) m.set(k, { etudiant: i.etudiant, jours: [] });
      m.get(k).jours.push(i);
    });
    return [...m.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, recherche]);

  const traites = filtre(data?.traites || []);
  const nbHier = groupes.filter((g) => g.jours.some((j) => j.estHier)).length;

  return (
    <div style={s.page}>
      <div style={s.wrap}>
        <Sidebar onLogout={handleLogout} />

        <div style={{ ...s.card, padding: 24 }}>
          <h1 style={{ margin: 0, fontSize: 28, textAlign: 'center', color: '#111827' }}>Absences à traiter</h1>
          <p style={{ margin: '6px 0 16px', textAlign: 'center', color: '#6b7280', fontSize: 14 }}>
            Les noms restent colorés jusqu'à ce que la situation soit documentée.
          </p>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={18} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
              <input style={{ ...s.input, paddingLeft: 38 }} placeholder="Rechercher un élève..." value={recherche} onChange={(e) => setRecherche(e.target.value)} />
            </div>
            <select style={{ ...s.input, width: 'auto' }} value={jours} onChange={(e) => setJours(Number(e.target.value))}>
              <option value={7}>7 derniers jours</option>
              <option value={14}>14 derniers jours</option>
              <option value={30}>30 derniers jours</option>
              <option value={90}>90 derniers jours</option>
            </select>
            <button style={s.btnGhost} onClick={charger}><RefreshCw size={14} style={{ verticalAlign: -2 }} /> Actualiser</button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button style={onglet === 'attente' ? s.btn : s.btnGhost} onClick={() => setOnglet('attente')}>
              À traiter ({groupes.length}){nbHier ? ` · ${nbHier} d'hier` : ''}
            </button>
            <button style={onglet === 'traites' ? s.btn : s.btnGhost} onClick={() => setOnglet('traites')}>
              Traités ({traites.length})
            </button>
          </div>
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', color: '#6b7280' }}>Chargement...</p>
        ) : error ? (
          <p style={{ textAlign: 'center', color: '#b91c1c' }}>{error}</p>
        ) : onglet === 'attente' ? (
          groupes.length === 0 ? (
            <div style={{ ...s.card, padding: 32, textAlign: 'center', color: '#059669' }}>
              Aucune absence en attente de traitement.
            </div>
          ) : groupes.map((g) => <CarteEleve key={g.etudiant._id} groupe={g} onSave={sauver} />)
        ) : traites.length === 0 ? (
          <div style={{ ...s.card, padding: 32, textAlign: 'center', color: '#6b7280' }}>Rien de traité sur cette période.</div>
        ) : (
          <div style={s.card}>
            {traites.map((i) => (
              <div key={`${i.etudiant._id}_${i.jour}`} style={{ padding: '12px 18px', borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <div>
                  <strong>{i.etudiant.nomComplet}</strong>
                  <span style={{ color: '#6b7280', fontSize: 13 }}> — {fmtJour(i.jour)}</span>
                  <div style={{ fontSize: 13, color: '#059669' }}>
                    {STATUTS[i.suivi.statut]}{i.suivi.note ? ` · ${i.suivi.note}` : ''}
                    <span style={{ color: '#9ca3af' }}> (par {i.suivi.traiteParNom})</span>
                  </div>
                </div>
                <button style={s.btnGhost} onClick={() => annuler(i)}>Annuler</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}