'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const { OdooClient } = require('./odoo');
const { collect } = require('./collect');
const { demoPayload } = require('./demo');

const ROOT = path.join(__dirname, '..');
const CACHE_FILE = path.join(ROOT, 'data', 'cache.json');

function readJson(file, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

const cfg = {
  familles: readJson(path.join(ROOT, 'config', 'familles.json')),
  capacite: readJson(path.join(ROOT, 'config', 'capacite.json')),
  ecran: readJson(path.join(ROOT, 'config', 'ecran.json')),
  cagnotte: readJson(path.join(ROOT, 'config', 'cagnotte.json')),
};
const screen = {
  defaultView: cfg.ecran.defaultView || 'a',
  idleReturnSeconds: cfg.ecran.idleReturnSeconds ?? 120,
  rotationSeconds: cfg.ecran.rotationSeconds ?? 0,
};

const DEMO_MODE = process.env.DEMO_MODE === '1' || !process.env.ODOO_URL;
const REFRESH_MS = Math.max(1, Number(process.env.REFRESH_MINUTES) || 5) * 60000;
const PORT = Number(process.env.PORT) || 8080;

const state = { payload: null };

async function refresh() {
  const odoo = new OdooClient({
    url: process.env.ODOO_URL,
    db: process.env.ODOO_DB,
    login: process.env.ODOO_LOGIN,
    apiKey: process.env.ODOO_API_KEY,
  });
  try {
    await odoo.connect();
    state.payload = await collect(odoo, cfg);
    state.payload.meta.screen = screen;
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(state.payload));
    console.log(`[sync] OK — Odoo ${state.payload.meta.odooVersion || '?'} (${new Date().toISOString()})`);
  } catch (e) {
    console.error('[sync] échec :', e.message);
    if (!state.payload) state.payload = readJson(CACHE_FILE, null);
    if (state.payload) {
      const at = new Date(state.payload.meta.generatedAt).toLocaleString('fr-CH', { timeZone: 'Europe/Zurich' });
      state.payload.meta.warning = `Synchronisation Odoo en échec — données du ${at}`;
    }
  }
}

const app = express();
app.disable('x-powered-by');

app.get('/api/dashboard', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (DEMO_MODE) return res.json(demoPayload(screen));
  if (!state.payload) return res.status(503).json({ error: 'Première synchronisation Odoo en cours ou en échec — voir les logs du serveur.' });
  res.json(state.payload);
});

app.get('/healthz', (req, res) => res.json({ ok: true, demo: DEMO_MODE }));

app.use(express.static(path.join(ROOT, 'public'), { index: 'index.html' }));

app.listen(PORT, () => {
  console.log(`Écran dépôt sur http://localhost:${PORT} ${DEMO_MODE ? '(mode démo, sans Odoo)' : ''}`);
  if (!DEMO_MODE) {
    refresh();
    setInterval(refresh, REFRESH_MS);
  }
});
