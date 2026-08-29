'use strict';

const W = require('./weeks');

const round = (v) => Math.round(v);

/**
 * Agrégation pure de la cagnotte : crédits et débits par mois (janvier = 0)
 * → solde cumulé, totaux, projection de fin d'année au rythme moyen constaté.
 */
function summarize({ credits, debits, monthNow, objectifAnnuel = null, personnes = null }) {
  const cumul = [];
  let s = 0;
  for (let i = 0; i < 12; i++) {
    if (i <= monthNow) {
      s += (credits[i] || 0) - (debits[i] || 0);
      cumul.push(round(s));
    } else {
      cumul.push(null);
    }
  }
  const elapsed = monthNow + 1;
  const ytdCredits = round(credits.slice(0, elapsed).reduce((a, b) => a + b, 0));
  const ytdDebits = round(debits.slice(0, elapsed).reduce((a, b) => a + b, 0));
  const solde = round(s);
  const netMoyen = (ytdCredits - ytdDebits) / elapsed;
  const projectionFinAnnee = round(solde + netMoyen * (12 - elapsed));
  return {
    credits: credits.map(round),
    debits: debits.map(round),
    cumul,
    monthsElapsed: elapsed,
    ytdCredits,
    ytdDebits,
    solde,
    objectifAnnuel,
    personnes,
    projectionFinAnnee,
    partParPersonne: personnes ? round(projectionFinAnnee / personnes) : null,
  };
}

/**
 * Cagnotte d'équipe depuis Odoo :
 *  - crédits : factures clients validées de l'année × taux (avoirs déduits),
 *    plus les lignes analytiques positives du compte « erreurs » (bonus) ;
 *  - débits : lignes analytiques négatives de ce compte (heures des retours,
 *    achats/frais refaits — tout ce qui y est imputé).
 */
async function collectCagnotte(o, cfg, ctx) {
  const cag = cfg.cagnotte;
  if (!cag || cag.active === false) return null;

  const year = ctx.today.getUTCFullYear();
  const yearStart = `${year}-01-01`;
  const taux = Number(cag.tauxPourcentCA) || 0;
  const credits = Array(12).fill(0);
  const debits = Array(12).fill(0);
  const monthOf = (dateStr) => new Date(dateStr + 'T00:00:00Z').getUTCMonth();

  const moveFields = await o.fieldNames('account.move');
  const amountField = moveFields.has('amount_untaxed_signed') ? 'amount_untaxed_signed' : 'amount_untaxed';
  const invoices = await o.searchRead('account.move',
    [['move_type', 'in', ['out_invoice', 'out_refund']], ['state', '=', 'posted'], ['invoice_date', '>=', yearStart]],
    ['invoice_date', 'move_type', amountField], { limit: 5000 });
  for (const inv of invoices) {
    if (!inv.invoice_date) continue;
    let amount = inv[amountField] || 0;
    if (amountField === 'amount_untaxed' && inv.move_type === 'out_refund') amount = -amount;
    credits[monthOf(inv.invoice_date)] += amount * taux / 100;
  }

  let events = [];
  const accounts = await o.searchRead('account.analytic.account',
    [['name', 'ilike', cag.compteAnalytique]], ['name'], { limit: 5 });
  if (!accounts.length) {
    ctx.warnings.push(`compte analytique « ${cag.compteAnalytique} » introuvable dans Odoo`);
  } else {
    const lines = await o.searchRead('account.analytic.line',
      [['account_id', 'in', accounts.map((a) => a.id)], ['date', '>=', yearStart]],
      ['date', 'name', 'amount'], { limit: 5000, order: 'date desc' });
    for (const l of lines) {
      if (!l.date) continue;
      const m = monthOf(l.date);
      if (l.amount < 0) debits[m] += -l.amount;
      else credits[m] += l.amount; // ligne positive = bonus qui crédite la cagnotte
    }
    // Affichage par cause, jamais par personne : seul le libellé de la ligne
    // est montré — le nommer par la cause, pas par le collaborateur.
    events = lines.filter((l) => l.amount < 0).slice(0, 6).map((l) => ({
      d: W.fmtDayMonth(W.odooDay(l.date)),
      label: l.name || 'Imputation',
      amount: round(-l.amount),
    }));
  }

  return {
    currency: 'CHF',
    ...summarize({
      credits, debits,
      monthNow: ctx.today.getUTCMonth(),
      objectifAnnuel: cag.objectifAnnuel || null,
      personnes: cag.personnes || null,
    }),
    events,
    tauxPourcentCA: taux,
    afficherMontants: cag.afficherMontants !== false,
  };
}

module.exports = { summarize, collectCagnotte };
