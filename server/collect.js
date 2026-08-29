'use strict';

const W = require('./weeks');
const { buildMatcher, buildSavDetector, isDoneStage, norm } = require('./mapping');
const { collectCagnotte } = require('./cagnotte');

const idOf = (m2o) => (Array.isArray(m2o) ? m2o[0] : null);
const nameOf = (m2o) => (Array.isArray(m2o) ? String(m2o[1] || '') : '');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** "Miguel Da Silva & Dario Rossi" / "A, B & C" à partir des noms d'utilisateurs. */
function teamLabel(names) {
  if (!names.length) return 'Non assigné';
  if (names.length === 1) return names[0];
  if (names.length === 2) return names.join(' & ');
  return names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
}

/**
 * Congés validés (hr.leave) chevauchant [start, end], regroupés par jour civil.
 * Renvoie { byUser: Map<userId, Set<dayTime>>, error } — vide si le modèle
 * n'est pas accessible avec les droits de l'utilisateur API.
 */
async function fetchLeaves(o, startDay, endDay) {
  const byUser = new Map();
  try {
    const leaves = await o.searchRead('hr.leave',
      [['state', '=', 'validate'],
        ['date_from', '<=', endDay.toISOString().slice(0, 10) + ' 23:59:59'],
        ['date_to', '>=', startDay.toISOString().slice(0, 10) + ' 00:00:00']],
      ['employee_id', 'date_from', 'date_to'], { limit: 500 });
    const empIds = leaves.map((l) => idOf(l.employee_id));
    const emps = await o.read('hr.employee', empIds, ['user_id']);
    const empUser = new Map(emps.map((e) => [e.id, idOf(e.user_id)]));
    for (const l of leaves) {
      const uid = empUser.get(idOf(l.employee_id));
      if (!uid) continue;
      const from = W.odooDay(l.date_from), to = W.odooDay(l.date_to);
      if (!from || !to) continue;
      for (let d = new Date(Math.max(from, startDay)); d <= to && d <= endDay; d = W.addDays(d, 1)) {
        const wd = (d.getUTCDay() + 6) % 7;
        if (wd >= 5) continue; // week-ends hors capacité
        if (!byUser.has(uid)) byUser.set(uid, new Set());
        byUser.get(uid).add(d.getTime());
      }
    }
    return { byUser, error: null };
  } catch (e) {
    return { byUser, error: e.message };
  }
}

/** Vue A — interventions Field Service de la semaine courante, groupées par équipe du jour. */
async function collectWeek(o, cfg, ctx) {
  const fields = await o.fieldNames('project.task');
  if (!fields.has('planned_date_begin')) {
    throw new Error('project.task sans champ planned_date_begin — module Field Service/planning introuvable');
  }
  // Odoo ≤16 : planned_date_end ; ≥17 : la fin du créneau Gantt est date_deadline.
  const endField = fields.has('planned_date_end') ? 'planned_date_end' : 'date_deadline';

  const startStr = ctx.monday.toISOString().slice(0, 10) + ' 00:00:00';
  const endStr = W.addDays(ctx.monday, 4).toISOString().slice(0, 10) + ' 23:59:59';
  const domain = [
    ['planned_date_begin', '!=', false],
    ['planned_date_begin', '<=', endStr],
    [endField, '>=', startStr],
  ];
  if (fields.has('is_fsm')) domain.push(['is_fsm', '=', true]);

  const taskFields = ['name', 'planned_date_begin', endField, 'user_ids', 'partner_id', 'project_id'];
  const tasks = await o.searchRead('project.task', domain, taskFields,
    { limit: 300, order: 'planned_date_begin asc' });

  const userIds = uniqFlat(tasks.map((t) => t.user_ids || []));
  const users = await o.read('res.users', userIds, ['name']);
  const userName = new Map(users.map((u) => [u.id, u.name]));
  const partners = await o.read('res.partner', tasks.map((t) => idOf(t.partner_id)), ['name', 'city']);
  const partnerById = new Map(partners.map((p) => [p.id, p]));

  const savDetect = buildSavDetector(cfg.familles.motsClesSav);
  const rows = new Map(); // clé = ids utilisateurs triés → une ligne par équipe du moment

  const rowFor = (ids) => {
    const key = ids.length ? [...ids].sort((a, b) => a - b).join(',') : 'none';
    if (!rows.has(key)) {
      const names = ids.map((id) => userName.get(id)).filter(Boolean);
      rows.set(key, {
        tag: ids.length > 1 ? 'Équipe' : 'Poseur',
        name: teamLabel(names),
        role: null,
        bars: [],
        _poseDays: 0,
      });
    }
    return rows.get(key);
  };

  for (const t of tasks) {
    const begin = W.odooDay(t.planned_date_begin);
    const end = W.odooDay(t[endField]) || begin;
    if (!begin) continue;
    const d0 = clamp(Math.round((begin - ctx.monday) / W.DAY), 0, 4);
    const d1 = clamp(Math.round((end - ctx.monday) / W.DAY), 0, 4);
    const len = Math.max(1, d1 - d0 + 1);
    const partner = partnerById.get(idOf(t.partner_id));
    const projectName = nameOf(t.project_id);
    const sav = savDetect(`${t.name} ${projectName}`);
    const fam = ctx.matcher.match({ productName: `${t.name} ${projectName}` });
    const row = rowFor(t.user_ids || []);
    row.bars.push({
      d: d0, len,
      fam: !sav && fam ? fam : 'sav',
      kind: sav ? 'sav' : 'job',
      t: partner ? `${partner.name}${partner.city ? ' — ' + partner.city : ''}` : (projectName || t.name),
      q: partner ? t.name : (projectName || ''),
    });
    if (!sav) row._poseDays += len;
  }

  // Absences de la semaine → barres hachurées sur la ligne du poseur concerné.
  const leaves = await fetchLeaves(o, ctx.monday, W.addDays(ctx.monday, 4));
  if (leaves.error) ctx.warnings.push('congés illisibles (' + leaves.error + ')');
  let leaveDays = 0;
  for (const [uid, daySet] of leaves.byUser) {
    leaveDays += daySet.size;
    const row = rowFor([uid]);
    const sorted = [...daySet].sort((a, b) => a - b);
    let runStart = null, prev = null;
    const flush = () => {
      if (runStart === null) return;
      const d = Math.round((runStart - ctx.monday.getTime()) / W.DAY);
      const len = Math.round((prev - runStart) / W.DAY) + 1;
      row.bars.push({ d: clamp(d, 0, 4), len: clamp(len, 1, 5 - clamp(d, 0, 4)), fam: 'off', kind: 'off', t: 'Absence / congé', q: '' });
    };
    for (const time of sorted) {
      if (prev !== null && time - prev === W.DAY) { prev = time; continue; }
      flush(); runStart = time; prev = time;
    }
    flush();
  }

  const sortedRows = [...rows.values()].sort((a, b) => b._poseDays - a._poseDays);
  const poseDays = sortedRows.reduce((s, r) => s + r._poseDays, 0);
  const savDays = sortedRows.reduce((s, r) => s + r.bars.filter((b) => b.kind === 'sav').reduce((x, b) => x + b.len, 0), 0);
  sortedRows.forEach((r) => delete r._poseDays);

  const capBase = capacityForWeek(cfg, ctx.monday);
  const capacityDays = Math.max(0, round1(capBase - leaveDays / (cfg.capacite.tailleEquipeMoyenne || 2)));

  const wk = W.isoWeek(ctx.monday);
  return {
    iso: wk.week,
    label: W.weekLongLabel(ctx.monday),
    days: [0, 1, 2, 3, 4].map((i) => {
      const d = W.addDays(ctx.monday, i);
      return { lab: W.DAYS_FR_SHORT[i], n: d.getUTCDate(), today: d.getTime() === ctx.today.getTime() };
    }),
    rows: sortedRows,
    capacityDays,
    poseDays: round1(poseDays),
    savDays: round1(savDays),
  };
}

function capacityForWeek(cfg, monday) {
  const base = Number(cfg.capacite.joursParSemaine) || 25;
  const override = (cfg.capacite.overrides || {})[W.weekKey(monday)];
  return override !== undefined ? Number(override) : base;
}

function uniqFlat(arrays) {
  return [...new Set(arrays.flat())];
}

/** Vue B — commandes confirmées non terminées, quantités par famille et par semaine. */
async function collectLoad(o, cfg, ctx) {
  const H = cfg.ecran.horizonWeeks || 12;
  const firstMonday = W.addDays(ctx.monday, 7);

  const soFields = await o.fieldNames('sale.order');
  const extra = ['project_ids', 'tasks_ids', 'commitment_date'].filter((f) => soFields.has(f));
  const orders = await o.searchRead('sale.order', [['state', '=', 'sale']],
    ['name', 'partner_id', 'amount_total', 'date_order', ...extra],
    { limit: 1000, order: 'date_order desc' });

  // Un chantier est terminé quand son projet est à une étape « Terminé » (ou annulé).
  const projectIds = uniqFlat(orders.map((so) => so.project_ids || []));
  let doneProjects = new Set();
  if (projectIds.length) {
    try {
      const prjs = await o.read('project.project', projectIds, ['stage_id']);
      doneProjects = new Set(prjs
        .filter((p) => isDoneStage(nameOf(p.stage_id), cfg.familles.etapesTerminees))
        .map((p) => p.id));
    } catch (e) {
      ctx.warnings.push('étapes de projet illisibles (' + e.message + ')');
    }
  }
  const kept = orders.filter((so) => {
    const prjs = so.project_ids || [];
    return !(prjs.length && prjs.every((id) => doneProjects.has(id)));
  });

  // Date de pose d'une commande : première intervention planifiée, sinon date d'engagement.
  const taskIds = uniqFlat(kept.map((so) => so.tasks_ids || []));
  const taskDate = new Map();
  if (taskIds.length) {
    try {
      const tks = await o.read('project.task', taskIds.slice(0, 4000), ['planned_date_begin']);
      for (const t of tks) if (t.planned_date_begin) taskDate.set(t.id, W.odooDay(t.planned_date_begin));
    } catch (e) {
      ctx.warnings.push('dates d’intervention illisibles (' + e.message + ')');
    }
  }
  const bucketOf = (so) => {
    const dates = (so.tasks_ids || []).map((id) => taskDate.get(id)).filter(Boolean);
    const planned = dates.length ? new Date(Math.min(...dates)) : null;
    const day = planned || W.odooDay(so.commitment_date);
    if (!day) return { idx: null, day: null };
    return { idx: W.weeksBetween(firstMonday, day), day };
  };

  const lineFields = await o.fieldNames('sale.order.line');
  const hasDelivered = lineFields.has('qty_delivered');
  const lines = await o.searchRead('sale.order.line',
    [['order_id', 'in', kept.map((so) => so.id)], ['display_type', '=', false]],
    ['order_id', 'name', 'product_id', 'product_uom_qty', ...(hasDelivered ? ['qty_delivered'] : [])],
    { limit: 8000 });
  const products = await o.read('product.product', lines.map((l) => idOf(l.product_id)), ['categ_id']);
  const categOfProduct = new Map(products.map((p) => [p.id, nameOf(p.categ_id)]));

  const famIds = cfg.familles.familles.map((f) => f.id);
  const zeros = () => Array(H).fill(0);
  const unitsByFam = Object.fromEntries(famIds.map((id) => [id, zeros()]));
  const unplannedByFam = Object.fromEntries(famIds.map((id) => [id, 0]));
  const soBucket = new Map(kept.map((so) => [so.id, bucketOf(so)]));
  const soFams = new Map();
  let unplannedOrders = new Set(), lateOrders = new Set(), unclassifiedUnits = 0;

  for (const l of lines) {
    const qty = (l.product_uom_qty || 0) - (hasDelivered ? (l.qty_delivered || 0) : 0);
    if (qty <= 0) continue;
    const fam = ctx.matcher.match({
      categoryPath: categOfProduct.get(idOf(l.product_id)) || '',
      productName: `${nameOf(l.product_id)} ${l.name || ''}`,
    });
    if (!fam) { unclassifiedUnits += qty; continue; }
    const orderId = idOf(l.order_id);
    const { idx } = soBucket.get(orderId) || { idx: null };
    if (!soFams.has(orderId)) soFams.set(orderId, new Map());
    soFams.get(orderId).set(fam, (soFams.get(orderId).get(fam) || 0) + qty);
    if (idx === null) { unplannedByFam[fam] += qty; unplannedOrders.add(orderId); continue; }
    if (idx < 0) { unplannedByFam[fam] += qty; lateOrders.add(orderId); continue; }
    if (idx >= H) continue; // au-delà de l'horizon affiché
    unitsByFam[fam][idx] += qty;
  }

  // Capacité par semaine de l'horizon : base/override, congés futurs déduits.
  const capacity = [];
  const horizonLeaves = cfg.capacite.deduireConges
    ? await fetchLeaves(o, firstMonday, W.addDays(firstMonday, H * 7 - 1))
    : { byUser: new Map(), error: null };
  if (horizonLeaves.error) ctx.warnings.push('congés futurs illisibles');
  for (let i = 0; i < H; i++) {
    const monday = W.addDays(firstMonday, i * 7);
    let leave = 0;
    for (const daySet of horizonLeaves.byUser.values()) {
      for (const time of daySet) {
        if (time >= monday.getTime() && time < monday.getTime() + 7 * W.DAY) leave++;
      }
    }
    capacity.push(Math.max(0, round1(capacityForWeek(cfg, monday) - leave / (cfg.capacite.tailleEquipeMoyenne || 2))));
  }

  // Prochains chantiers marquants : plus grosses commandes planifiées de l'horizon.
  const partners = await o.read('res.partner', kept.map((so) => idOf(so.partner_id)), ['name', 'city']);
  const partnerById = new Map(partners.map((p) => [p.id, p]));
  const famLabel = new Map(cfg.familles.familles.map((f) => [f.id, f.label]));
  const next = kept
    .filter((so) => { const b = soBucket.get(so.id); return b && b.idx !== null && b.idx >= 0 && b.idx < H && soFams.has(so.id); })
    .sort((a, b) => b.amount_total - a.amount_total)
    .slice(0, 6)
    .map((so) => {
      const b = soBucket.get(so.id);
      const partner = partnerById.get(idOf(so.partner_id));
      const fams = [...soFams.get(so.id).entries()].sort((x, y) => y[1] - x[1]);
      return {
        s: 'S' + W.isoWeek(b.day).week,
        idx: b.idx,
        t: partner ? `${partner.name}${partner.city ? ' — ' + partner.city : ''}` : so.name,
        q: fams.slice(0, 3).map(([id, n]) => `${Math.round(n)} ${famLabel.get(id).toLowerCase()}`).join(' · '),
        fams: fams.map(([id]) => id).slice(0, 3),
      };
    })
    .sort((a, b) => a.idx - b.idx)
    .map(({ idx, ...rest }) => rest);

  const notes = [];
  if (unplannedOrders.size) notes.push(`${unplannedOrders.size} commande(s) sans date de pose`);
  if (lateOrders.size) notes.push(`${lateOrders.size} commande(s) à replanifier (date passée)`);
  if (unclassifiedUnits) notes.push(`${Math.round(unclassifiedUnits)} article(s) hors familles`);

  return {
    weeks: [...Array(H)].map((_, i) => {
      const monday = W.addDays(firstMonday, i * 7);
      const prev = W.addDays(monday, -7);
      return {
        s: W.isoWeek(monday).week,
        label: W.weekRangeLabel(monday),
        month: monday.getUTCMonth() !== prev.getUTCMonth() && i > 0 ? W.MONTHS_FR_TICK[monday.getUTCMonth()] : null,
      };
    }),
    unitsByFam,
    capacity,
    next,
    unplanned: notes.length ? { note: notes.join(' · '), byFam: unplannedByFam } : null,
  };
}

/** Point d'entrée : assemble la charge utile complète servie au frontend. */
async function collect(odoo, cfg) {
  const today = W.zurichDay();
  const ctx = {
    today,
    monday: W.mondayOf(today),
    matcher: buildMatcher(cfg.familles.familles),
    warnings: [],
  };

  const week = await collectWeek(odoo, cfg, ctx);
  const load = await collectLoad(odoo, cfg, ctx);
  let cagnotte = null;
  try {
    cagnotte = await collectCagnotte(odoo, cfg, ctx);
  } catch (e) {
    ctx.warnings.push('cagnotte illisible (' + e.message + ')');
  }

  return {
    meta: {
      source: 'odoo',
      generatedAt: new Date().toISOString(),
      odooVersion: odoo.serverVersion,
      warning: ctx.warnings.length ? ctx.warnings.join(' · ') : null,
      screen: {
        defaultView: cfg.ecran.defaultView || 'a',
        idleReturnSeconds: cfg.ecran.idleReturnSeconds ?? 120,
        rotationSeconds: cfg.ecran.rotationSeconds ?? 0,
      },
    },
    families: cfg.familles.familles.map(({ id, label, color, ink, daysPerUnit }) =>
      ({ id, label, color, ink, daysPerUnit })),
    week,
    load,
    cagnotte,
  };
}

module.exports = { collect };
