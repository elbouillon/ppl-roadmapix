'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildMatcher, buildSavDetector, isDoneStage } = require('../server/mapping');
const famillesCfg = require('../config/familles.json');

const matcher = buildMatcher(famillesCfg.familles);

test('classement par catégorie d’article (prioritaire)', () => {
  assert.equal(matcher.match({ categoryPath: 'All / Fenêtres PVC', productName: 'Store banne' }), 'fen');
  assert.equal(matcher.match({ categoryPath: 'Tous / Stores extérieurs' }), 'sto');
  assert.equal(matcher.match({ categoryPath: 'Portes de garage sectionnelles' }), 'gar');
});

test('classement par mots-clés du libellé produit, accents ignorés', () => {
  assert.equal(matcher.match({ productName: 'Fenetre 3 vantaux blanc' }), 'fen');
  assert.equal(matcher.match({ productName: 'VÉRANDA alu 24 m2' }), 'ver');
  assert.equal(matcher.match({ productName: 'Moustiquaire enroulable' }), 'mou');
  assert.equal(matcher.match({ productName: 'Pose et déplacement' }), null);
});

test('détection SAV', () => {
  const sav = buildSavDetector(famillesCfg.motsClesSav);
  assert.equal(sav('SAV — store bloqué'), true);
  assert.equal(sav('Dépannage volet Mermoud'), true);
  assert.equal(sav('Villa Rochat — pose fenêtres'), false);
});

test('étapes de projet terminées', () => {
  const done = famillesCfg.etapesTerminees;
  assert.equal(isDoneStage('Terminé', done), true);
  assert.equal(isDoneStage('TERMINE', done), true);
  assert.equal(isDoneStage('En pose', done), false);
  assert.equal(isDoneStage('Nouveau', done), false);
});
