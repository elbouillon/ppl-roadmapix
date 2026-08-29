'use strict';

const { summarize } = require('./cagnotte');

/**
 * Données de démonstration — mêmes structures que collect.js.
 * Une copie est embarquée dans public/index.html (constante DEMO) pour que la
 * page fonctionne aussi hors serveur : garder les deux synchronisées.
 */
const FIXTURE = {
  families: [
    { id: 'fen', label: 'Fenêtres', color: '#3987e5', ink: '#ffffff', daysPerUnit: 0.5 },
    { id: 'sto', label: 'Stores', color: '#d95926', ink: '#ffffff', daysPerUnit: 0.35 },
    { id: 'vol', label: 'Volets', color: '#199e70', ink: '#08130d', daysPerUnit: 0.4 },
    { id: 'ver', label: 'Vérandas', color: '#c98500', ink: '#161005', daysPerUnit: 10 },
    { id: 'per', label: 'Pergolas', color: '#d55181', ink: '#1c060e', daysPerUnit: 4 },
    { id: 'mou', label: 'Moustiquaires', color: '#008300', ink: '#ffffff', daysPerUnit: 0.25 },
    { id: 'gar', label: 'Portes de garage', color: '#9085e9', ink: '#100c2a', daysPerUnit: 1.5 },
  ],
  week: {
    iso: 35,
    label: 'lundi 24 – vendredi 28 août',
    days: [
      { lab: 'LUN', n: 24, today: false }, { lab: 'MAR', n: 25, today: false },
      { lab: 'MER', n: 26, today: false }, { lab: 'JEU', n: 27, today: true },
      { lab: 'VEN', n: 28, today: false },
    ],
    rows: [
      { tag: 'Équipe', name: 'Miguel & Dario', role: 'Pose fenêtres', bars: [
        { d: 0, len: 3, fam: 'fen', kind: 'job', t: 'Villa Rochat — Yverdon-les-Bains', q: '12 fenêtres PVC' },
        { d: 3, len: 2, fam: 'fen', kind: 'job', t: 'PPE Les Vergers — Payerne', q: '8 fenêtres alu' }] },
      { tag: 'Équipe', name: 'Thierry & João', role: 'Stores & toiles', bars: [
        { d: 0, len: 1, fam: 'sav', kind: 'sav', t: 'SAV — 3 interventions', q: 'Grandson · Orbe' },
        { d: 1, len: 3, fam: 'sto', kind: 'job', t: 'PPE Bellevue — Neuchâtel', q: '14 stores à lamelles' },
        { d: 4, len: 1, fam: 'sto', kind: 'job', t: 'Rés. du Coteau — Boudry', q: '4 stores toile' }] },
      { tag: 'Équipe', name: 'Nicolas & Pedro', role: 'Vérandas & pergolas', bars: [
        { d: 0, len: 5, fam: 'ver', kind: 'job', t: 'Véranda Dubois — Estavayer-le-Lac', q: '24 m² · semaine complète' }] },
      { tag: 'Équipe', name: 'Stéphane & Rui', role: 'Volets & moustiquaires', bars: [
        { d: 0, len: 2, fam: 'vol', kind: 'job', t: 'Villa Mermoud — Orbe', q: '10 volets alu' },
        { d: 2, len: 1, fam: 'sav', kind: 'sav', t: 'SAV — dépannages', q: '3 interventions' },
        { d: 3, len: 2, fam: 'per', kind: 'job', t: 'Pergola Favre — Cheseaux-Noréaz', q: 'bioclimatique 4 × 6 m' }] },
      { tag: 'Équipe', name: 'Karim & Hugo', role: 'Pose mixte', bars: [
        { d: 0, len: 2, fam: 'off', kind: 'off', t: 'Vacances', q: '' },
        { d: 2, len: 3, fam: 'vol', kind: 'job', t: 'Villa Kaufmann — Le Landeron', q: '8 volets + 6 moustiquaires' }] },
      { tag: 'Atelier', name: 'Frédéric', role: 'Préparation & SAV', bars: [
        { d: 0, len: 2, fam: 'sav', kind: 'sav', t: 'Préparation chantiers S36', q: 'vitrages + quincaillerie' },
        { d: 2, len: 1, fam: 'mou', kind: 'job', t: 'Confection moustiquaires', q: 'atelier · 12 cadres' },
        { d: 3, len: 2, fam: 'sav', kind: 'sav', t: 'Réceptions fournisseurs', q: '+ SAV comptoir' }] },
    ],
    capacityDays: 23,
    poseDays: 22,
    savDays: 8,
  },
  load: {
    weeks: [
      { s: 36, label: '31 août – 4 sept.', month: null },
      { s: 37, label: '7 – 11 sept.', month: 'SEPT.' },
      { s: 38, label: '14 – 18 sept.', month: null },
      { s: 39, label: '21 – 25 sept.', month: null },
      { s: 40, label: '28 sept. – 2 oct.', month: null },
      { s: 41, label: '5 – 9 oct.', month: 'OCT.' },
      { s: 42, label: '12 – 16 oct.', month: null },
      { s: 43, label: '19 – 23 oct.', month: null },
      { s: 44, label: '26 – 30 oct.', month: null },
      { s: 45, label: '2 – 6 nov.', month: 'NOV.' },
      { s: 46, label: '9 – 13 nov.', month: null },
      { s: 47, label: '16 – 20 nov.', month: null },
    ],
    unitsByFam: {
      fen: [18, 12, 16, 8, 4, 0, 6, 20, 22, 14, 10, 6],
      sto: [8, 14, 10, 6, 4, 3, 2, 12, 6, 16, 8, 4],
      vol: [6, 8, 4, 5, 0, 2, 0, 10, 0, 6, 4, 0],
      ver: [0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      per: [1, 0, 2, 1, 0, 0, 0, 0, 0, 2, 0, 0],
      mou: [5, 4, 0, 6, 3, 0, 4, 6, 0, 0, 8, 3],
      gar: [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 2],
    },
    capacity: [24, 24, 24, 24, 24, 24, 24, 24, 20, 20, 24, 24],
    next: [
      { s: 'S36', t: 'Immeuble Le Castel — Yverdon-les-Bains', q: '24 fenêtres · 12 stores', fams: ['fen', 'sto'] },
      { s: 'S37', t: 'Villa Berset — Avenches', q: '1 véranda (18 m²)', fams: ['ver'] },
      { s: 'S38', t: 'PPE Champ-Pittet — Cheseaux', q: '2 pergolas · 10 stores', fams: ['per', 'sto'] },
      { s: 'S43', t: 'EMS Les Jardins — Moudon', q: '20 fenêtres · 20 volets', fams: ['fen', 'vol'] },
      { s: 'S44', t: 'Villa Nguyen — Grandson', q: '1 véranda (30 m²)', fams: ['ver'] },
      { s: 'S45', t: 'Halle Rossier SA — Payerne', q: '2 portes de garage', fams: ['gar'] },
    ],
    unplanned: { note: '3 commandes sans date de pose', byFam: { fen: 9, sto: 6, vol: 0, ver: 0, per: 1, mou: 4, gar: 0 } },
  },
  cagnotte: {
    currency: 'CHF',
    ...summarize({
      credits: [1150, 1220, 1400, 1350, 1280, 1420, 1180, 1250, 0, 0, 0, 0],
      debits: [220, 540, 1950, 760, 310, 420, 95, 680, 0, 0, 0, 0],
      monthNow: 7,
      objectifAnnuel: 15000,
      personnes: 12,
    }),
    events: [
      { d: '26 août', label: 'Retour chantier — joint de véranda refait', amount: 540 },
      { d: '19 août', label: 'Store recommandé — erreur de mesure', amount: 380 },
      { d: '12 août', label: 'Déplacement à vide — matériel oublié au dépôt', amount: 120 },
      { d: '30 juil.', label: 'Coulisses de volets recommandées — mauvaise couleur', amount: 265 },
      { d: '8 juil.', label: 'Retour chantier — réglage pergola', amount: 95 },
    ],
    tauxPourcentCA: 0.5,
    afficherMontants: true,
  },
};

function demoPayload(screen) {
  return {
    meta: {
      source: 'demo',
      generatedAt: new Date().toISOString(),
      odooVersion: null,
      warning: null,
      screen,
    },
    ...structuredClone(FIXTURE),
  };
}

module.exports = { demoPayload };
