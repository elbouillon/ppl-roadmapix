'use strict';

/** Minuscules sans accents, pour des comparaisons tolérantes. */
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Moteur de classification produit → famille, piloté par config/familles.json.
 * La catégorie d'article prime sur les mots-clés du libellé : deux passes.
 */
function buildMatcher(familles) {
  const byCategory = [];
  const byKeyword = [];
  for (const f of familles) {
    for (const c of f.categories || []) byCategory.push([norm(c), f.id]);
    for (const w of f.motsCles || []) byKeyword.push([norm(w), f.id]);
  }
  return {
    match({ categoryPath = '', productName = '' } = {}) {
      const cp = norm(categoryPath);
      if (cp) for (const [needle, id] of byCategory) if (cp.includes(needle)) return id;
      const pn = norm(productName);
      if (pn) for (const [needle, id] of byKeyword) if (pn.includes(needle)) return id;
      return null;
    },
  };
}

function buildSavDetector(motsClesSav) {
  const needles = (motsClesSav || []).map(norm).filter(Boolean);
  return (text) => {
    const t = norm(text);
    return needles.some((n) => t.includes(n));
  };
}

function isDoneStage(stageName, etapesTerminees) {
  const s = norm(stageName);
  return (etapesTerminees || []).map(norm).some((e) => s === e || s.includes(e));
}

module.exports = { norm, buildMatcher, buildSavDetector, isDoneStage };
