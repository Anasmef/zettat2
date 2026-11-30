import React, { useState } from 'react';
import axios from 'axios';
import { Calendar, Book, Clock, Check, X, Users, AlertCircle, Trash2, Edit } from 'lucide-react';

// En local -> serveur local ; en production (kastler.ma) -> même domaine
const API = window.location.hostname === 'localhost' ? 'http://localhost:5000/api' : '/api';
const authHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });

const statutActuel = (p) => (!p.present ? 'absent' : p.retardMinutes > 0 ? 'retard' : 'present');

const BOUTONS = [
  { k: 'present', label: 'Présent', color: '#10b981' },
  { k: 'retard', label: 'Retard', color: '#f59e0b' },
  { k: 'absent', label: 'Absent', color: '#dc2626' }
];

const st = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 },
  modal: { background: '#fff', borderRadius: 12, width: '100%', maxWidth: 900, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,.25)' },
  head: { padding: 24, borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  stat: { padding: 16, borderRadius: 8, border: '1px solid' },
  th: { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 500, color: '#6b7280', background: '#f9fafb', borderBottom: '1px solid #e5e7eb' },
  td: { padding: '10px 14px', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle', fontSize: 14 },
  small: { padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12 },
  iconBtn: (bg) => ({ padding: '4px 8px', background: bg, color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' })
};

export default function SessionDetailsModal({ session, userRole, formatDate, formatHoraire, onClose, onUpdated, onDeleted }) {
  const estAdmin = userRole === 'admin';

  const [notifier, setNotifier] = useState(false);
  const [busyId, setBusyId] = useState(null);

  // saisie des minutes de retard (facultative)
  const [retardOuvert, setRetardOuvert] = useState(null);
  const [retardValeur, setRetardValeur] = useState('');

  // saisie de la remarque
  const [remarqueOuverte, setRemarqueOuverte] = useState(null);
  const [remarqueValeur, setRemarqueValeur] = useState('');

  const envoyer = async (p, body) => {
    try {
      setBusyId(p._id);
      const res = await axios.patch(
        `${API}/admin/presences/${p._id}/statut`,
        { ...body, notifier },
        authHeaders()
      );
      onUpdated(res.data.presence);
      return true;
    } catch (e) {
      alert(e.response?.data?.message || e.response?.data?.error || 'Erreur lors de la modification');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  // clic sur Présent / Absent = changement immédiat ; clic sur Retard = champ minutes facultatif
  const choisir = (p, k) => {
    setRemarqueOuverte(null);
    if (k === 'retard') {
      setRetardOuvert(p._id);
      setRetardValeur(p.retardMinutes > 0 && !p.retardSansDuree ? String(p.retardMinutes) : '');
      return;
    }
    setRetardOuvert(null);
    if (statutActuel(p) !== k) envoyer(p, { statut: k });
  };

  const validerRetard = async (p) => {
    const v = retardValeur.trim();
    if (v !== '' && (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > 60)) {
      alert('Minutes : un nombre entre 1 et 60, ou laisser vide.');
      return;
    }
    // vide => retard sans durée
    const ok = await envoyer(p, { statut: 'retard', retardMinutes: v === '' ? 0 : Number(v) });
    if (ok) setRetardOuvert(null);
  };

  const ouvrirRemarque = (p) => {
    setRetardOuvert(null);
    setRemarqueOuverte(p._id);
    setRemarqueValeur(p.remarque || '');
  };

  const validerRemarque = async (p) => {
    const statut = statutActuel(p);
    const ok = await envoyer(p, {
      statut,
      retardMinutes: statut === 'retard' && !p.retardSansDuree ? p.retardMinutes : 0,
      remarque: remarqueValeur
    });
    if (ok) setRemarqueOuverte(null);
  };

  const supprimer = async (p) => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette présence ?')) return;
    try {
      setBusyId(p._id);
      await axios.delete(`${API}/presences/${p._id}`, authHeaders());
      onDeleted(p._id);
    } catch (e) {
      alert(e.response?.data?.error || 'Erreur lors de la suppression');
    } finally {
      setBusyId(null);
    }
  };

  const nbRetards = session.presences.filter((p) => p.present && p.retardMinutes > 0).length;

  return (
    <div style={st.overlay}>
      <div style={st.modal}>
        <div style={st.head}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Calendar size={20} color="#2563eb" /> {formatDate(session.date)}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 14, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Book size={16} /> {session.cours}{session.matiere ? ` — ${session.matiere}` : ''}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} /> {formatHoraire(session.presences[0]?.heure, session.presences[0]?.periode)}
              {session.nomProfesseur ? ` · ${session.nomProfesseur}` : ''}
            </p>
          </div>
          <button onClick={onClose} style={{ padding: 8, background: 'transparent', border: 'none', cursor: 'pointer', color: '#6b7280' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 16, marginBottom: 20 }}>
            <div style={{ ...st.stat, background: '#f0fdf4', borderColor: '#bbf7d0', color: '#166534' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 500 }}><Check size={18} /> Présents</div>
              <p style={{ margin: '6px 0 0', fontSize: 24, fontWeight: 700 }}>{session.presentCount}</p>
            </div>
            <div style={{ ...st.stat, background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 500 }}><X size={18} /> Absents</div>
              <p style={{ margin: '6px 0 0', fontSize: 24, fontWeight: 700 }}>{session.totalCount - session.presentCount}</p>
            </div>
            <div style={{ ...st.stat, background: '#fef3c7', borderColor: '#fde68a', color: '#92400e' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 500 }}><AlertCircle size={18} /> Retards</div>
              <p style={{ margin: '6px 0 0', fontSize: 24, fontWeight: 700 }}>{nbRetards}</p>
            </div>
            <div style={{ ...st.stat, background: '#eff6ff', borderColor: '#bfdbfe', color: '#1e40af' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 500 }}><Users size={18} /> Taux de présence</div>
              <p style={{ margin: '6px 0 0', fontSize: 24, fontWeight: 700 }}>{session.attendanceRate}%</p>
            </div>
          </div>

          {estAdmin && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#374151', marginBottom: 12 }}>
              <input type="checkbox" checked={notifier} onChange={(e) => setNotifier(e.target.checked)} />
              Notifier les parents par WhatsApp lors d'un changement (retard / absence)
            </label>
          )}

          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', background: '#f3f4f6', borderBottom: '1px solid #e5e7eb', fontWeight: 500, fontSize: 14 }}>
              Liste des étudiants
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={st.th}>Étudiant</th>
                    <th style={st.th}>Statut</th>
                    <th style={st.th}>Retard</th>
                    <th style={st.th}>Remarque</th>
                    {estAdmin && <th style={st.th}></th>}
                  </tr>
                </thead>
                <tbody>
                  {session.presences.map((p) => {
                    const actuel = statutActuel(p);
                    const occupe = busyId === p._id;
                    return (
                      <tr key={p._id} style={{ opacity: occupe ? 0.5 : 1 }}>
                        <td style={{ ...st.td, fontWeight: 500 }}>{p.etudiant?.nomComplet || '—'}</td>

                        {/* STATUT */}
                        <td style={st.td}>
                          {estAdmin ? (
                            <div style={{ display: 'flex', gap: 4 }}>
                              {BOUTONS.map((b) => {
                                const on = actuel === b.k;
                                return (
                                  <button
                                    key={b.k}
                                    disabled={occupe}
                                    onClick={() => choisir(p, b.k)}
                                    style={{
                                      padding: '4px 10px', fontSize: 12, borderRadius: 6,
                                      cursor: 'pointer',
                                      border: `1px solid ${b.color}`,
                                      background: on ? b.color : '#fff',
                                      color: on ? '#fff' : b.color
                                    }}
                                  >
                                    {b.label}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 12, fontSize: 12, fontWeight: 500, border: '1px solid',
                              ...(p.present
                                ? { background: '#f0fdf4', color: '#166534', borderColor: '#bbf7d0' }
                                : { background: '#fef2f2', color: '#991b1b', borderColor: '#fecaca' })
                            }}>
                              {p.present ? <Check size={12} /> : <X size={12} />}
                              {actuel === 'retard' ? 'En retard' : p.present ? 'Présent' : 'Absent'}
                            </span>
                          )}
                        </td>

                        {/* MINUTES DE RETARD (facultatif) */}
                        <td style={st.td}>
                          {retardOuvert === p._id ? (
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <input
                                type="number" min="1" max="60" autoFocus
                                value={retardValeur}
                                placeholder="min (facultatif)"
                                onChange={(e) => setRetardValeur(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') validerRetard(p); if (e.key === 'Escape') setRetardOuvert(null); }}
                                style={{ ...st.small, width: 120 }}
                              />
                              <button style={st.iconBtn('#10b981')} onClick={() => validerRetard(p)} title="Valider le retard"><Check size={12} /></button>
                              <button style={st.iconBtn('#6b7280')} onClick={() => setRetardOuvert(null)} title="Annuler"><X size={12} /></button>
                            </div>
                          ) : actuel === 'retard' ? (
                            <span style={{ color: '#92400e', fontWeight: 500 }}>
                              {p.retardSansDuree ? 'Retard (durée non précisée)' : `${p.retardMinutes} min`}
                            </span>
                          ) : (
                            <span style={{ color: '#9ca3af' }}>—</span>
                          )}
                        </td>

                        {/* REMARQUE */}
                        <td style={st.td}>
                          {remarqueOuverte === p._id ? (
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <input
                                type="text" autoFocus value={remarqueValeur}
                                onChange={(e) => setRemarqueValeur(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') validerRemarque(p); if (e.key === 'Escape') setRemarqueOuverte(null); }}
                                placeholder="Remarque..."
                                style={{ ...st.small, width: '100%', minWidth: 140 }}
                              />
                              <button style={st.iconBtn('#10b981')} onClick={() => validerRemarque(p)}><Check size={12} /></button>
                              <button style={st.iconBtn('#6b7280')} onClick={() => setRemarqueOuverte(null)}><X size={12} /></button>
                            </div>
                          ) : (
                            <span style={{ color: '#6b7280' }}>{p.remarque || '—'}</span>
                          )}
                        </td>

                        {estAdmin && (
                          <td style={st.td}>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button style={st.iconBtn('#3b82f6')} onClick={() => ouvrirRemarque(p)} title="Modifier la remarque"><Edit size={12} /></button>
                              <button style={st.iconBtn('#dc2626')} onClick={() => supprimer(p)} title="Supprimer"><Trash2 size={12} /></button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div style={{ padding: '16px 24px', borderTop: '1px solid #e5e7eb', background: '#f9fafb' }}>
          <button
            onClick={onClose}
            style={{ width: '100%', padding: '10px 16px', background: '#4b5563', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 500, cursor: 'pointer' }}
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}