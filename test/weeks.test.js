'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const W = require('../server/weeks');

test('isoWeek : semaines connues', () => {
  assert.deepEqual(W.isoWeek(new Date('2026-08-27T00:00:00Z')), { year: 2026, week: 35 });
  assert.deepEqual(W.isoWeek(new Date('2026-08-24T00:00:00Z')), { year: 2026, week: 35 });
  assert.deepEqual(W.isoWeek(new Date('2026-01-01T00:00:00Z')), { year: 2026, week: 1 });
  assert.deepEqual(W.isoWeek(new Date('2026-12-28T00:00:00Z')), { year: 2026, week: 53 });
  assert.deepEqual(W.isoWeek(new Date('2025-12-29T00:00:00Z')), { year: 2026, week: 1 });
});

test('mondayOf : retombe sur le lundi de la semaine', () => {
  const monday = new Date('2026-08-24T00:00:00Z');
  assert.equal(W.mondayOf(new Date('2026-08-27T00:00:00Z')).getTime(), monday.getTime());
  assert.equal(W.mondayOf(monday).getTime(), monday.getTime());
  assert.equal(W.mondayOf(new Date('2026-08-30T00:00:00Z')).getTime(), monday.getTime());
});

test('odooDay : datetime UTC converti en jour civil suisse', () => {
  // 23:30 UTC un lundi = mardi 01:30 à Zurich (heure d'été) → jour civil mardi.
  assert.equal(W.odooDay('2026-08-24 23:30:00').toISOString().slice(0, 10), '2026-08-25');
  assert.equal(W.odooDay('2026-08-24 06:00:00').toISOString().slice(0, 10), '2026-08-24');
  assert.equal(W.odooDay('2026-08-24').toISOString().slice(0, 10), '2026-08-24');
  assert.equal(W.odooDay(false), null);
});

test('weeksBetween : indices de semaines par rapport à un lundi de référence', () => {
  const ref = new Date('2026-08-31T00:00:00Z'); // lundi S36
  assert.equal(W.weeksBetween(ref, new Date('2026-08-31T00:00:00Z')), 0);
  assert.equal(W.weeksBetween(ref, new Date('2026-09-04T00:00:00Z')), 0);
  assert.equal(W.weeksBetween(ref, new Date('2026-09-07T00:00:00Z')), 1);
  assert.equal(W.weeksBetween(ref, new Date('2026-08-27T00:00:00Z')), -1);
});

test('libellés français', () => {
  const monday = new Date('2026-08-31T00:00:00Z');
  assert.equal(W.weekRangeLabel(monday), '31 août – 4 sept.');
  assert.equal(W.weekLongLabel(new Date('2026-08-24T00:00:00Z')), 'lundi 24 – vendredi 28 août');
  assert.equal(W.weekKey(monday), '2026-W36');
});
