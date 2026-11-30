import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  Calendar, ChevronLeft, ChevronRight, Search, X, Check, Phone, Clock, FileText, AlertTriangle, Book, User, UserX
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { clearAppCache } from '../utils/clearCache';

// En local -> serveur local ; en production (kastler.ma) -> même domaine
const API = window.location.hostname === 'localhost' ? 'http://localhost:5000/api' : '/api';
const TZ = 'Africa/Casablanca';
const authHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });

/* ---------- Dates (format YYYY-MM-DD, heure du Maroc) ---------- */
const aujourdhui = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const decaler = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const fmtFR = (d) => d.split('-').reverse().join('/');
const fmtDateTime = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const libelle = (d) => {
  const t = aujourdhui();
  if (d === t) return "Aujourd'hui";
  if (d === decaler(t, -1)) return 'Hier';
  if (d === decaler(t, 1)) return 'Demain';
  const s = new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const fmtLong = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' });

const initiales = (n) =>
  (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const STATUTS_ABS = {
  certificat_medical: 'Certificat médical remis',
  engagement_signe: 'Engagement signé',
  autre: 'Autre action'
};
const ACTIONS_RETARD = {
  renvoi_eleve: "Renvoi de l'élève",
  avertissement: 'Avertissement',
  convocation_parents: 'Convocation des parents',
  autre: 'Autre action'
};
const paletteRetard = (n) =>
  n >= 3 ? { bg: '#fef2f2', fg: '#b91c1c', bd: '#fecaca' }
  : n === 2 ? { bg: '#fff7ed', fg: '#c2410c', bd: '#fed7aa' }
  : { bg: '#fefce8', fg: '#a16207', bd: '#fde68a' };

const CSS = `
.sj-page{min-height:100vh;background:linear-gradient(135deg,#EBF8FF 0%,#E0F2FE 100%);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#111827}
.sj-head{background:#fff;padding:22px 20px 18px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.08);border-bottom:1px solid #e5e7eb}
.sj-head h1{margin:0;font-size:30px;font-weight:800;color:#1f2937}
.sj-head p{margin:6px 0 0;font-size:14px;color:#6b7280}
.sj-body{max-width:1200px;margin:0 auto;padding:28px 20px 40px}
.sj-card{background:#fff;border-radius:18px;box-shadow:0 4px 14px rgba(15,23,42,.08);border:1px solid #e5e7eb;margin-bottom:24px}
.sj-nav{display:grid;grid-template-columns:1fr auto 1fr;gap:20px;align-items:center;padding:24px}
.sj-nav-btn{display:flex;align-items:center;justify-content:center;gap:8px;padding:14px 18px;border:none;border-radius:10px;background:linear-gradient(135deg,#3b82f6,#2563eb);color:#fff;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,.35);transition:transform .15s,box-shadow .15s}
.sj-nav-btn:hover{transform:translateY(-1px);box-shadow:0 5px 12px rgba(37,99,235,.4)}
.sj-center{text-align:center;min-width:220px}
.sj-center h2{margin:6px 0 4px;font-size:30px;font-weight:800}
.sj-center .d{color:#6b7280;font-size:15px}
.sj-chip-back{margin-top:10px;padding:8px 16px;border:none;border-radius:8px;background:#dbeafe;color:#1e40af;font-weight:700;font-size:14px;cursor:pointer}
.sj-date-input{margin-top:10px;margin-left:8px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;color:#334155;background:#fff}
.sj-main{position:relative;padding:26px 24px 24px;overflow:hidden}
.sj-main::before{content:"";position:absolute;top:0;left:0;right:0;height:5px;background:linear-gradient(90deg,#3b82f6,#10b981,#8b5cf6)}
.sj-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;margin-bottom:20px}
.sj-stat{border-radius:14px;padding:14px 16px;border:1px solid}
.sj-stat b{font-size:28px;line-height:1;display:block}
.sj-stat span{font-size:13px}
.sj-alert{display:flex;gap:10px;align-items:flex-start;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px 14px;margin-bottom:20px;font-size:14px;color:#9a3412}
.sj-days{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.sj-day-chip{padding:5px 12px;border-radius:99px;border:1px solid #fdba74;background:#fff;color:#c2410c;font-size:13px;font-weight:700;cursor:pointer}
.sj-bar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.sj-input,.sj-select{padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px;background:#fff;box-sizing:border-box}
.sj-h2{display:flex;align-items:center;gap:10px;font-size:18px;font-weight:800;margin:24px 0 12px}
.sj-count{font-size:13px;font-weight:800;padding:2px 10px;border-radius:99px}
.sj-row{display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:center;background:#fff;border:1px solid #e5e7eb;border-left:5px solid #dc2626;border-radius:14px;padding:14px 16px;margin-bottom:10px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.sj-row.ret{grid-template-columns:1fr auto auto auto}
.sj-row.ok{border-left-color:#10b981;grid-template-columns:1fr auto}
.sj-name{font-weight:800;font-size:16px;color:#b91c1c}
.sj-meta{font-size:13px;color:#64748b;margin-top:3px;display:flex;gap:12px;flex-wrap:wrap}
.sj-btn{padding:9px 16px;border:none;border-radius:10px;cursor:pointer;font-size:14px;font-weight:700;background:linear-gradient(135deg,#3b82f6,#2563eb);color:#fff}
.sj-btn:disabled{opacity:.5;cursor:default}
.sj-ghost{padding:9px 14px;border:1px solid #cbd5e1;border-radius:10px;cursor:pointer;font-size:14px;background:#fff;color:#334155}
.sj-empty{text-align:center;padding:40px 16px;color:#6b7280}
.sj-empty h3{margin:12px 0 4px;font-size:16px;font-weight:700;color:#4b5563}
.sj-empty p{margin:0;font-size:13px}
.sj-sel{position:sticky;bottom:14px;background:#0f172a;color:#fff;border-radius:14px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;margin-top:10px;z-index:5}
.sj-over{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;z-index:1000}
.sj-modal{background:#fff;border-radius:16px;width:100%;max-width:640px;max-height:90vh;overflow-y:auto}
.sj-pill{padding:8px 14px;border-radius:99px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;font-size:13px;font-weight:600;color:#334155}
.sj-pill.on{background:#2563eb;border-color:#2563eb;color:#fff}
.sj-stat{display:flex;align-items:center;gap:14px;background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:16px;box-shadow:0 1px 3px rgba(15,23,42,.05)}
.sj-stat-ic{width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.sj-stat b{display:block;font-size:28px;line-height:1.1}
.sj-stat span{font-size:13px;color:#64748b}
.sj-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px;margin-bottom:8px}
.sj-ac{background:#fff;border:1px solid #e5e7eb;border-top:4px solid #ef4444;border-radius:16px;padding:16px;box-shadow:0 2px 8px rgba(15,23,42,.06);display:flex;flex-direction:column;gap:12px;transition:transform .15s,box-shadow .15s}
.sj-ac:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(15,23,42,.1)}
.sj-ac.ok{border-top-color:#10b981}
.sj-ac-top{display:flex;align-items:center;gap:12px}
.sj-ck{width:18px;height:18px;accent-color:#2563eb;cursor:pointer;flex-shrink:0}
.sj-av{width:46px;height:46px;border-radius:50%;background:linear-gradient(135deg,#fecaca,#fca5a5);color:#991b1b;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;flex-shrink:0}
.sj-av.ok{background:linear-gradient(135deg,#a7f3d0,#6ee7b7);color:#065f46}
.sj-ac-id{min-width:0;flex:1}
.sj-ac-name{font-weight:800;font-size:16px;color:#111827;line-height:1.25}
.sj-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
.sj-chip{padding:2px 10px;border-radius:99px;font-size:12px;font-weight:700}
.sj-chip.blue{background:#dbeafe;color:#1e40af}
.sj-chip.red{background:#fee2e2;color:#b91c1c}
.sj-chip.amber{background:#fef3c7;color:#92400e}
.sj-chip.green{background:#d1fae5;color:#047857}
.sj-seances{display:flex;flex-direction:column;gap:6px;background:#f8fafc;border-radius:12px;padding:10px 12px}
.sj-seance{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;font-size:13px;color:#475569}
.sj-seance span{display:inline-flex;align-items:center;gap:5px}
.sj-seance .m{font-weight:700;color:#0f172a}
.sj-phones{display:flex;gap:8px;flex-wrap:wrap}
.sj-tel{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:99px;background:#ecfdf5;color:#047857;font-size:12px;font-weight:700;text-decoration:none;border:1px solid #a7f3d0}
.sj-ac-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:auto;padding-top:12px;border-top:1px dashed #e5e7eb}
.sj-tag{font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:7px;color:#475569}
.sj-tag.red{color:#dc2626}
.sj-tag.red::before{content:"";width:8px;height:8px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 3px #fee2e2}
.sj-btn.go{background:linear-gradient(135deg,#10b981,#059669);display:inline-flex;align-items:center;gap:6px}
.sj-h2{padding-bottom:10px;border-bottom:2px solid #f1f5f9}
@media(max-width:420px){.sj-grid{grid-template-columns:1fr}}
@media(max-width:760px){
  .sj-nav{grid-template-columns:1fr}
  .sj-center{order:-1}
  .sj-row,.sj-row.ret{grid-template-columns:1fr}
}
`;

/* ---------- Modal : valider une ou plusieurs absences ---------- */
function ModalValidation({ items, jour, onClose, onDone }) {
  const [statut, setStatut] = useState('certificat_medical');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const confirmer = async () => {
    if (statut === 'autre' && !note.trim()) return setErr("Précisez l'action dans la note.");
    try {
      setBusy(true);
      setErr('');
      await Promise.all(
        items.map((i) =>
          axios.put(`${API}/absences/traiter`, { etudiantId: i.etudiant._id, dates: [jour], statut, note }, authHeaders())
        )
      );
      onDone();
    } catch (e) {
      setErr(e.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  return (
    <div className="sj-over">
      <div className="sj-modal">
        <div style={{ padding: 20, borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>Valider {items.length > 1 ? `${items.length} absences` : "l'absence"} — {fmtFR(jour)}</h3>
          <button className="sj-ghost" style={{ padding: 6 }} onClick={onClose}><X size={16} /></button>
        </div>
        <div style={{ padding: 20 }}>
          <div style={{ marginBottom: 16 }}>
            {items.map((i) => (
              <div key={i.etudiant._id} style={{ fontSize: 14, padding: '4px 0' }}><b>{i.etudiant.nomComplet}</b></div>
            ))}
          </div>
          <p style={{ margin: '0 0 8px', fontSize: 13, color: '#64748b' }}>Quelle est la situation ?</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {Object.entries(STATUTS_ABS).map(([k, v]) => (
              <button key={k} className={`sj-pill ${statut === k ? 'on' : ''}`} onClick={() => setStatut(k)}>{v}</button>
            ))}
          </div>
          <input
            className="sj-input" style={{ width: '100%' }}
            placeholder={statut === 'autre' ? 'Précisez (obligatoire)' : 'Note (facultatif)'}
            value={note} onChange={(e) => setNote(e.target.value)}
          />
          {err && <p style={{ color: '#b91c1c', fontSize: 13, margin: '10px 0 0' }}>{err}</p>}
          <button className="sj-btn" style={{ marginTop: 16, width: '100%' }} disabled={busy} onClick={confirmer}>
            {busy ? 'Validation...' : 'Valider — retirer le rouge'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Modal : cumul + action disciplinaire d'un élève en retard ---------- */
function ModalRetard({ etudiantId, onClose, onDone }) {
  const [d, setD] = useState(null);
  const [type, setType] = useState('autre');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    axios.get(`${API}/retards/etudiant/${etudiantId}`, authHeaders())
      .then((r) => { setD(r.data); setType(r.data.suggestion?.type || 'autre'); })
      .catch((e) => setErr(e.response?.data?.message || e.message));
  }, [etudiantId]);

  const enregistrer = async () => {
    if (type === 'autre' && !note.trim()) return setErr("Précisez l'action dans la note.");
    try {
      setBusy(true);
      setErr('');
      await axios.post(`${API}/retards/${etudiantId}/action`, { type, note }, authHeaders());
      onDone();
    } catch (e) {
      setErr(e.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  return (
    <div className="sj-over">
      <div className="sj-modal">
        <div style={{ padding: 20, borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18 }}>{d?.etudiant.nomComplet || 'Chargement...'}</h3>
            {d && <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>{(d.etudiant.cours || []).join(', ')} — {d.total} retard(s) cette année</p>}
          </div>
          <button className="sj-ghost" style={{ padding: 6, height: 32 }} onClick={onClose}><X size={16} /></button>
        </div>
        {d && (
          <div style={{ padding: 20 }}>
            {d.suggestion && d.enAttente && (
              <p style={{ margin: '0 0 10px', fontSize: 13, color: '#64748b' }}>
                Mesure conseillée : <b style={{ color: '#0f172a' }}>{d.suggestion.label}</b>
              </p>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {Object.entries(ACTIONS_RETARD).map(([k, v]) => (
                <button key={k} className={`sj-pill ${type === k ? 'on' : ''}`} onClick={() => setType(k)}>{v}</button>
              ))}
            </div>
            <input className="sj-input" style={{ width: '100%' }} placeholder={type === 'autre' ? 'Précisez (obligatoire)' : 'Note (facultatif)'} value={note} onChange={(e) => setNote(e.target.value)} />
            {err && <p style={{ color: '#b91c1c', fontSize: 13, margin: '10px 0 0' }}>{err}</p>}
            <button className="sj-btn" style={{ marginTop: 14, width: '100%' }} disabled={busy} onClick={enregistrer}>
              {busy ? 'Enregistrement...' : "Enregistrer l'action"}
            </button>

            <h4 style={{ margin: '22px 0 8px', fontSize: 15 }}>Historique des actions</h4>
            {d.actions.length === 0 ? <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>Aucune action enregistrée.</p>
              : d.actions.map((a) => (
                <div key={a._id} style={{ fontSize: 14, padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                  <b>{ACTIONS_RETARD[a.type]}</b> — {fmtDateTime(a.date)} <span style={{ color: '#94a3b8' }}>(au {a.numeroRetard}e retard, par {a.parNom})</span>
                  {a.note && <div style={{ color: '#64748b', fontSize: 13 }}>{a.note}</div>}
                </div>
              ))}

            <h4 style={{ margin: '22px 0 8px', fontSize: 15 }}>Tous les retards de l'année</h4>
            {d.retards.map((r) => (
              <div key={r._id} style={{ fontSize: 14, padding: '6px 0', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{fmtDateTime(r.dateSession)} — {r.cours}{r.matiere ? ` (${r.matiere})` : ''}</span>
                <span style={{ color: '#a16207', fontWeight: 600 }}>{r.retardSansDuree ? 'durée non précisée' : `${r.retardMinutes} min`}</span>
              </div>
            ))}
          </div>
        )}
        {!d && err && <p style={{ padding: 20, color: '#b91c1c' }}>{err}</p>}
      </div>
    </div>
  );
}

/* ---------- Page ---------- */
export default function SuiviAbsencesRetards() {
  const [date, setDate] = useState(aujourdhui());
  const [data, setData] = useState(null);
  const [recherche, setRecherche] = useState('');
  const [classe, setClasse] = useState('');
  const [selection, setSelection] = useState(new Set());
  const [cible, setCible] = useState(null);
  const [retardId, setRetardId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const charger = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const r = await axios.get(`${API}/suivi/jour`, { ...authHeaders(), params: { date } });
      setData(r.data);
      setSelection(new Set());
    } catch (e) {
      setError(e.response?.data?.message || e.response?.data?.error || e.message);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => { charger(); }, [charger]);

  const handleLogout = async () => {
    localStorage.removeItem('token');
    sessionStorage.clear();
    await clearAppCache();
    window.location.href = '/login';
  };

  const q = recherche.trim().toLowerCase();
  const okEtu = (e) =>
    (!q || e.nomComplet.toLowerCase().includes(q)) && (!classe || (e.cours || []).includes(classe));

  const absences = useMemo(() => (data?.absences || []).filter((i) => okEtu(i.etudiant)), [data, q, classe]); // eslint-disable-line
  const retards = useMemo(() => (data?.retards || []).filter((i) => okEtu(i.etudiant)), [data, q, classe]); // eslint-disable-line
  const aValider = absences.filter((i) => !i.suivi);
  const validees = absences.filter((i) => i.suivi);

  const classes = useMemo(() => {
    const s = new Set();
    [...(data?.absences || []), ...(data?.retards || [])].forEach((i) => (i.etudiant.cours || []).forEach((c) => s.add(c)));
    return [...s].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [data]);

  const autresJours = (data?.joursEnAttente || []).filter((j) => j.jour !== date);
  const nbRetardsATraiter = (data?.retards || []).filter((r) => r.enAttente).length;
  const estAujourdhui = date === aujourdhui();

  const basculer = (id) => {
    const n = new Set(selection);
    n.has(id) ? n.delete(id) : n.add(id);
    setSelection(n);
  };

  const annuler = async (i) => {
    if (!window.confirm('Remettre cette absence en rouge (à valider) ?')) return;
    try {
      await axios.put(`${API}/absences/traiter`, { etudiantId: i.etudiant._id, dates: [date], statut: 'a_traiter' }, authHeaders());
      charger();
    } catch (e) {
      alert(e.response?.data?.message || 'Erreur');
    }
  };

  const tel = (e) => {
    const l = [];
    if (e.telephonePere) l.push(['Père', e.telephonePere]);
    if (e.telephoneMere) l.push(['Mère', e.telephoneMere]);
    if (!l.length && e.telephoneEtudiant) l.push(['Élève', e.telephoneEtudiant]);
    if (!l.length) return null;
    return (
      <div className="sj-phones">
        {l.map(([r, n]) => (
          <a key={r} className="sj-tel" href={`tel:${n}`}><Phone size={12} /> {r} · {n}</a>
        ))}
      </div>
    );
  };

  const seances = (details, avecMinutes) => (
    <div className="sj-seances">
      {details.map((d, k) => (
        <div className="sj-seance" key={k}>
          <span className="m" dir="auto"><Book size={13} /> {d.matiere || d.cours}</span>
          {d.heure && <span><Clock size={13} /> {d.heure}</span>}
          {d.nomProfesseur && <span dir="auto"><User size={13} /> {d.nomProfesseur}</span>}
          {avecMinutes && (
            <span style={{ color: '#a16207', fontWeight: 700 }}>
              {d.sansDuree ? 'durée non précisée' : `${d.minutes} min`}
            </span>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="sj-page">
      <style>{CSS}</style>
      <Sidebar onLogout={handleLogout} />

      <div className="sj-head">
        <h1>Suivi des Absences et Retards</h1>
        <p>Consultez et validez les absences et les retards jour par jour</p>
      </div>

      <div className="sj-body">
        {/* ===== Navigation par jour ===== */}
        <div className="sj-card sj-nav">
          <button className="sj-nav-btn" onClick={() => setDate(decaler(date, -1))}>
            <ChevronLeft size={18} /> Jour précédent
          </button>

          <div className="sj-center">
            <Calendar size={34} color="#3b82f6" />
            <h2>{libelle(date)}</h2>
            <div className="d">{fmtFR(date)}</div>
            <div>
              {!estAujourdhui && (
                <button className="sj-chip-back" onClick={() => setDate(aujourdhui())}>Retour à aujourd'hui</button>
              )}
              <input
                type="date"
                className="sj-date-input"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </div>
          </div>

          <button className="sj-nav-btn" onClick={() => setDate(decaler(date, 1))}>
            Jour suivant <ChevronRight size={18} />
          </button>
        </div>

        {/* ===== Contenu du jour ===== */}
        <div className="sj-card sj-main">
          {loading && <div className="sj-empty"><p>Chargement...</p></div>}
          {error && <div className="sj-empty" style={{ color: '#b91c1c' }}><p>{error}</p></div>}

          {!loading && !error && data && (
            <>
              <div className="sj-stats">
                {[
                  { n: data.absences.length, t: 'absent(s) ce jour', I: UserX, c: '#dc2626', bg: '#fef2f2' },
                  { n: data.retards.length, t: 'en retard ce jour', I: Clock, c: '#d97706', bg: '#fffbeb' },
                  { n: data.absences.filter((i) => !i.suivi).length, t: 'absence(s) à valider', I: FileText, c: '#e11d48', bg: '#fff1f2' },
                  { n: nbRetardsATraiter, t: 'retard(s) à traiter', I: AlertTriangle, c: '#ea580c', bg: '#fff7ed' }
                ].map(({ n, t, I, c, bg }) => (
                  <div className="sj-stat" key={t}>
                    <div className="sj-stat-ic" style={{ background: bg, color: c }}><I size={22} /></div>
                    <div><b style={{ color: '#111827' }}>{n}</b><span>{t}</span></div>
                  </div>
                ))}
              </div>

              {autresJours.length > 0 && (
                <div className="sj-alert">
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <b>Absences non validées sur d'autres jours</b>
                    <div className="sj-days">
                      {autresJours.map((j) => (
                        <button key={j.jour} className="sj-day-chip" onClick={() => setDate(j.jour)}>
                          {fmtFR(j.jour)} · {j.nb}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {data.nbPresencesJour === 0 ? (
                <div className="sj-empty">
                  <FileText size={48} color="#9ca3af" />
                  <h3>Aucune présence enregistrée pour cette date</h3>
                  <p>Sélectionnez une autre date pour voir les absences et les retards</p>
                </div>
              ) : (
                <>
                  <div className="sj-bar">
                    <div style={{ position: 'relative', flex: '1 1 240px' }}>
                      <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input className="sj-input" style={{ width: '100%', paddingLeft: 36 }} placeholder="Rechercher un élève..." value={recherche} onChange={(e) => setRecherche(e.target.value)} />
                    </div>
                    <select className="sj-select" value={classe} onChange={(e) => setClasse(e.target.value)}>
                      <option value="">Toutes les classes</option>
                      {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  {/* ===== ABSENCES ===== */}
                  <div className="sj-h2">
                    Absences à valider
                    <span className="sj-count" style={{ background: '#fee2e2', color: '#b91c1c' }}>{aValider.length}</span>
                  </div>

                  {aValider.length === 0 ? (
                    <div className="sj-empty" style={{ padding: '18px 0' }}><p>✅ Aucune absence en attente de validation pour ce jour.</p></div>
                  ) : (
                    <div className="sj-grid">
                      {aValider.map((i) => (
                        <div className="sj-ac" key={i.etudiant._id}>
                          <div className="sj-ac-top">
                            <input type="checkbox" className="sj-ck" checked={selection.has(i.etudiant._id)} onChange={() => basculer(i.etudiant._id)} />
                            <div className="sj-av">{initiales(i.etudiant.nomComplet)}</div>
                            <div className="sj-ac-id">
                              <div className="sj-ac-name">{i.etudiant.nomComplet}</div>
                              <div className="sj-chips">
                                <span className="sj-chip blue">{(i.etudiant.cours || []).join(', ') || i.etudiant.niveau || '—'}</span>
                                {i.journeeComplete
                                  ? <span className="sj-chip red">Absent toute la journée</span>
                                  : <span className="sj-chip amber">Absent à {i.seancesAbsentes}/{i.seancesTotal} séance(s)</span>}
                              </div>
                            </div>
                          </div>
                          {seances(i.details, false)}
                          {tel(i.etudiant)}
                          <div className="sj-ac-foot">
                            <span className="sj-tag red">Non validée</span>
                            <button className="sj-btn go" onClick={() => setCible([i])}><Check size={15} /> Valider</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selection.size > 0 && (
                    <div className="sj-sel">
                      <span>{selection.size} absence(s) sélectionnée(s)</span>
                      <span style={{ display: 'flex', gap: 8 }}>
                        <button className="sj-ghost" onClick={() => setSelection(new Set())}>Vider</button>
                        <button className="sj-btn" onClick={() => setCible(aValider.filter((i) => selection.has(i.etudiant._id)))}>
                          Valider la sélection
                        </button>
                      </span>
                    </div>
                  )}

                  {validees.length > 0 && (
                    <>
                      <div className="sj-h2">
                        Absences validées
                        <span className="sj-count" style={{ background: '#d1fae5', color: '#047857' }}>{validees.length}</span>
                      </div>
                      <div className="sj-grid">
                        {validees.map((i) => (
                          <div key={i.etudiant._id} className="sj-ac ok">
                            <div className="sj-ac-top">
                              <div className="sj-av ok"><Check size={22} /></div>
                              <div className="sj-ac-id">
                                <div className="sj-ac-name">{i.etudiant.nomComplet}</div>
                                <div className="sj-chips">
                                  <span className="sj-chip blue">{(i.etudiant.cours || []).join(', ') || '—'}</span>
                                  <span className="sj-chip green">{STATUTS_ABS[i.suivi.statut]}</span>
                                </div>
                              </div>
                            </div>
                            {i.suivi.note && <div style={{ fontSize: 13, color: '#475569' }}>{i.suivi.note}</div>}
                            <div className="sj-ac-foot">
                              <span className="sj-tag">par {i.suivi.traiteParNom}</span>
                              <button className="sj-ghost" onClick={() => annuler(i)}>Annuler</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {/* ===== RETARDS ===== */}
                  <div className="sj-h2" style={{ marginTop: 32 }}>
                    Retards du jour
                    <span className="sj-count" style={{ background: '#fef3c7', color: '#a16207' }}>{retards.length}</span>
                  </div>

                  {retards.length === 0 ? (
                    <div className="sj-empty" style={{ padding: '18px 0' }}><p>Aucun retard pour ce jour.</p></div>
                  ) : (
                    <div className="sj-grid">
                      {retards.map((l) => {
                        const c = paletteRetard(l.total);
                        return (
                          <div className="sj-ac" key={l.etudiant._id} style={{ borderTopColor: l.enAttente ? c.fg : '#10b981' }}>
                            <div className="sj-ac-top">
                              <div className="sj-av" style={{ background: c.bg, color: c.fg, border: `2px solid ${c.bd}` }}>{l.total}</div>
                              <div className="sj-ac-id">
                                <div className="sj-ac-name">{l.etudiant.nomComplet}</div>
                                <div className="sj-chips">
                                  <span className="sj-chip blue">{(l.etudiant.cours || []).join(', ') || l.etudiant.niveau || '—'}</span>
                                  <span className="sj-chip" style={{ background: c.bg, color: c.fg }}>{l.total} retard{l.total > 1 ? 's' : ''} cette année</span>
                                </div>
                              </div>
                            </div>
                            {seances(l.details, true)}
                            {tel(l.etudiant)}
                            {l.derniereAction && (
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                Dernière action : {ACTIONS_RETARD[l.derniereAction.type]} ({fmtDateTime(l.derniereAction.date)})
                              </div>
                            )}
                            <div className="sj-ac-foot">
                              <span className="sj-tag" style={{ color: l.enAttente ? '#111827' : '#059669' }}>
                                {l.enAttente ? l.suggestion?.label : 'Traité'}
                              </span>
                              <button className={l.enAttente ? 'sj-btn' : 'sj-ghost'} onClick={() => setRetardId(l.etudiant._id)}>
                                {l.enAttente ? 'Traiter' : 'Détails'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {cible && (
        <ModalValidation
          items={cible}
          jour={date}
          onClose={() => setCible(null)}
          onDone={() => { setCible(null); charger(); }}
        />
      )}
      {retardId && (
        <ModalRetard
          etudiantId={retardId}
          onClose={() => setRetardId(null)}
          onDone={() => { setRetardId(null); charger(); }}
        />
      )}
    </div>
  );
}