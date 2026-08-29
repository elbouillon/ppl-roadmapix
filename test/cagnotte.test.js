'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarize } = require('../server/cagnotte');

const demo = {
  credits: [1150, 1220, 1400, 1350, 1280, 1420, 1180, 1250, 0, 0, 0, 0],
  debits: [220, 540, 1950, 760, 310, 420, 95, 680, 0, 0, 0, 0],
  monthNow: 7,
  objectifAnnuel: 15000,
  personnes: 12,
};

test('summarize : totaux et solde', () => {
  const s = summarize(demo);
  assert.equal(s.ytdCredits, 10250);
  assert.equal(s.ytdDebits, 4975);
  assert.equal(s.solde, 5275);
  assert.equal(s.monthsElapsed, 8);
});

test('summarize : solde cumulé, mois négatif inclus, futurs à null', () => {
  const s = summarize(demo);
  assert.equal(s.cumul[0], 930);
  assert.equal(s.cumul[2], 1060); // mars plombé par le retour véranda (net −550)
  assert.equal(s.cumul[7], 5275);
  assert.equal(s.cumul[8], null);
  assert.equal(s.cumul[11], null);
});

test('summarize : projection au rythme moyen et part par personne', () => {
  const s = summarize(demo);
  // net moyen = (10250 − 4975) / 8 = 659.375 → 5275 + 4 × 659.375 = 7912.5
  assert.equal(s.projectionFinAnnee, 7913);
  assert.equal(s.partParPersonne, Math.round(7913 / 12));
});

test('summarize : sans personnes, pas de part', () => {
  const s = summarize({ ...demo, personnes: null });
  assert.equal(s.partParPersonne, null);
});
