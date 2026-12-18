import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Search, X, RefreshCw, Clock } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { clearAppCache } from '../utils/clearCache';

const API = 'http://localhost:5000/api';
const authHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const fmt = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

const ACTIONS = {
  renvoi_eleve: "Renvoi de l'élève",
  avertissement: 'Avertissement',
  convocation_parents: 'Convocation des parents',
  autre: 'Autre action'
};

// 1 retard = jaune, 2 = orange, 3 et plus = rouge
const palette = (n) =>
  n >= 3 ? { bg: '#fef2f2', fg: '#991b1b', bd: '#fecaca' }
  : n === 2 ? { bg: '#fff7ed', fg: '#9a3412', bd: '#fed7aa' }
  : { bg: '#fefce8', fg: '#854d0e', bd: '#fde68a' };

const s = {
  page: { minHeight: '100vh', background: 'linear-gradient(135deg,#EBF8FF 0%,#E0F2FE 100%)', padding: 20, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  wrap: { maxWidth: 1200, margin: '0 auto' },
  card: { background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', boxShadow: '0 1px 3px rgba(0,0,0,.1)', marginBottom: 24 },
  th: { padding: '12px 20px', textAlign: 'left', fontSize: 12, fontWeight: 500, color: '#6b7280', background: '#f9fafb', borderBottom: '1px solid #e5e7eb' },
  td: { padding: '14px 20px', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle', fontSize: 14 },
  btn: { padding: '8px 14px', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 500, background: '#4f46e5', color: '#fff' },
  btnGhost: { padding: '8px 14px', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14, background: '#fff', color: '#374151' },
  input: { width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, boxSizing: 'border-box' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 },
  modal: { background: '#fff', borderRadius: 12, width: '100%', maxWidth: 760, maxHeight: '90vh', overflowY: 'auto' }
};

const Pastille = ({ n }) => {
  const c = palette(n);
  return (
    <span style={{ display: 'inline-block', minWidth: 28, textAlign: 'center', padding: '4px 10px', borderRadius: 12, fontWeight: 700, background: c.bg, color: c.fg, border: `1px solid ${c.bd}` }}>
      {n}
    </span>
  );
};

export default function SuiviRetards() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recherche, setRecherche] = useState('');
  const [seulementATraiter, setSeulementATraiter] = useState(false);

  const [detail, setDetail] = useState(null);
  const [type, setType] = useState('renvoi_eleve');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const charger = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await axios.get(`${API}/retards/cumul`, authHeaders());
      setData(res.data);
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  const handleLogout = async () => {
    localStorage.removeItem('token');
    sessionStorage.clear();
    await clearAppCache();
    window.location.href = '/login';
  };

  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return (data?.etudiants || []).filter((l) =>
      (!seulementATraiter || l.enAttente) &&
      (!q || l.etudiant.nomComplet.toLowerCase().includes(q) ||
        (l.etudiant.cours || []).some((c) => c.toLowerCase().includes(q)))
    );
  }, [data, recherche, seulementATraiter]);

  const ouvrir = async (ligne) => {
    try {
      const res = await axios.get(`${API}/retards/etudiant/${ligne.etudiant._id}`, authHeaders());
      setDetail(res.data);
      setType(res.data.suggestion?.type || 'autre');
      setNote('');
      setFormError('');
    } catch (e) {
      alert(e.response?.data?.message || e.message);
    }
  };

  const enregistrer = async () => {
    if (type === 'autre' && !note.trim()) {
      setFormError("Précisez l'action dans la note.");
      return;
    }
    try {
      setSaving(true);
      await axios.post(`${API}/retards/${detail.etudiant._id}/action`, { type, note }, authHeaders());
      setDetail(null);
      await charger();
    } catch (e) {
      setFormError(e.response?.data?.message || e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={s.page}>
      <div style={s.wrap}>
        <Sidebar onLogout={handleLogout} />

        <div style={s.card}>
          <div style={{ padding: 24, textAlign: 'center' }}>
            <h1 style={{ margin: 0, fontSize: 28, color: '#111827' }}>Suivi des retards</h1>
            <p style={{ margin: '6px 0 0', color: '#6b7280', fontSize: 14 }}>
              Cumul de l'année {data?.anneeScolaire || ''} — 1 retard : renvoi · 2 : avertissement · 3 et plus : convocation des parents
            </p>
          </div>

          <div style={{ padding: '0 24px 20px', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search size={18} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
              <input
                style={{ ...s.input, paddingLeft: 38 }}
                placeholder="Rechercher un élève ou une classe..."
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#374151' }}>
              <input type="checkbox" checked={seulementATraiter} onChange={(e) => setSeulementATraiter(e.target.checked)} />
              Seulement ceux à traiter
            </label>
            <button style={s.btnGhost} onClick={charger}><RefreshCw size={14} style={{ verticalAlign: -2 }} /> Actualiser</button>
            {data && (
              <span style={{ fontSize: 14, color: '#6b7280' }}>
                {data.resume.eleves} élève(s) — <strong style={{ color: '#b91c1c' }}>{data.resume.enAttente} à traiter</strong>
              </span>
            )}
          </div>
        </div>

        <div style={s.card}>
          {loading ? (
            <p style={{ padding: 32, textAlign: 'center', color: '#6b7280' }}>Chargement...</p>
          ) : error ? (
            <p style={{ padding: 32, textAlign: 'center', color: '#b91c1c' }}>{error}</p>
          ) : liste.length === 0 ? (
            <p style={{ padding: 32, textAlign: 'center', color: '#6b7280' }}>Aucun élève avec des retards pour ces critères.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={s.th}>Élève</th>
                    <th style={s.th}>Classe</th>
                    <th style={s.th}>Retards</th>
                    <th style={s.th}>Minutes</th>
                    <th style={s.th}>Dernier retard</th>
                    <th style={s.th}>Mesure à prendre</th>
                    <th style={s.th}>Dernière action</th>
                    <th style={s.th}></th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((l) => (
                    <tr key={l.etudiant._id} style={{ background: l.enAttente ? palette(l.total).bg : '#fff' }}>
                      <td style={{ ...s.td, fontWeight: 600, color: l.enAttente ? palette(l.total).fg : '#111827' }}>
                        {l.etudiant.nomComplet}
                      </td>
                      <td style={s.td}>{(l.etudiant.cours || []).join(', ') || l.etudiant.niveau || '—'}</td>
                      <td style={s.td}><Pastille n={l.total} /></td>
                      <td style={s.td}>{l.minutes} min</td>
                      <td style={s.td}>{fmt(l.dernierRetard)}</td>
                      <td style={s.td}>
                        {l.enAttente ? <strong>{l.suggestion?.label}</strong> : <span style={{ color: '#059669' }}>Traité</span>}
                      </td>
                      <td style={{ ...s.td, color: '#6b7280' }}>
                        {l.derniereAction ? `${ACTIONS[l.derniereAction.type]} (${fmt(l.derniereAction.date)})` : '—'}
                      </td>
                      <td style={s.td}>
                        <button style={l.enAttente ? s.btn : s.btnGhost} onClick={() => ouvrir(l)}>
                          {l.enAttente ? 'Traiter' : 'Détails'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {detail && (
          <div style={s.overlay}>
            <div style={s.modal}>
              <div style={{ padding: 20, borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18 }}>{detail.etudiant.nomComplet}</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: '#6b7280' }}>
                    {(detail.etudiant.cours || []).join(', ')} — {detail.total} retard(s) cette année
                  </p>
                </div>
                <button style={{ ...s.btnGhost, padding: 6 }} onClick={() => setDetail(null)}><X size={18} /></button>
              </div>

              <div style={{ padding: 20 }}>
                <h4 style={{ margin: '0 0 10px', fontSize: 15 }}>Enregistrer l'action prise</h4>
                {detail.suggestion && detail.enAttente && (
                  <p style={{ margin: '0 0 10px', fontSize: 13, color: '#6b7280' }}>
                    Mesure conseillée pour {detail.total} retard(s) : <strong>{detail.suggestion.label}</strong>
                  </p>
                )}
                <div style={{ display: 'grid', gap: 10, gridTemplateColumns: '1fr', marginBottom: 12 }}>
                  <select style={s.input} value={type} onChange={(e) => setType(e.target.value)}>
                    {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input style={s.input} placeholder="Note (obligatoire pour « Autre action »)" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                {formError && <p style={{ color: '#b91c1c', fontSize: 13, margin: '0 0 10px' }}>{formError}</p>}
                <button style={s.btn} disabled={saving} onClick={enregistrer}>
                  {saving ? 'Enregistrement...' : 'Enregistrer l\'action'}
                </button>

                <h4 style={{ margin: '24px 0 10px', fontSize: 15 }}>Historique des actions</h4>
                {detail.actions.length === 0 ? (
                  <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>Aucune action enregistrée.</p>
                ) : detail.actions.map((a) => (
                  <div key={a._id} style={{ padding: '8px 12px', border: '1px solid #e5e7eb', borderRadius: 8, marginBottom: 6, fontSize: 14 }}>
                    <strong>{ACTIONS[a.type]}</strong> — {fmt(a.date)} (au {a.numeroRetard}e retard)
                    <div style={{ color: '#6b7280', fontSize: 13 }}>
                      par {a.parNom} {a.note ? `· ${a.note}` : ''}
                    </div>
                  </div>
                ))}

                <h4 style={{ margin: '24px 0 10px', fontSize: 15 }}>Retards enregistrés</h4>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={s.th}>Date</th><th style={s.th}>Cours</th><th style={s.th}>Professeur</th>
                        <th style={s.th}>Heure</th><th style={s.th}>Retard</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.retards.map((r) => (
                        <tr key={r._id}>
                          <td style={s.td}>{fmt(r.dateSession)}</td>
                          <td style={s.td}>{r.cours}{r.matiere ? ` — ${r.matiere}` : ''}</td>
                          <td style={s.td}>{r.nomProfesseur || '—'}</td>
                          <td style={s.td}>{r.heure || r.periode || '—'}</td>
                          <td style={s.td}><Clock size={13} style={{ verticalAlign: -2 }} /> {r.retardSansDuree ? 'Durée non précisée' : `${r.retardMinutes} min`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}