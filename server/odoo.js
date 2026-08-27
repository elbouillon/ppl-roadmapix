'use strict';

/**
 * Client JSON-RPC minimal pour l'API externe d'Odoo (compatible Odoo Online).
 * Authentification par login + clé API (la clé joue le rôle de mot de passe).
 */
class OdooClient {
  constructor({ url, db, login, apiKey }) {
    this.url = String(url || '').replace(/\/+$/, '');
    this.db = db;
    this.login = login;
    this.apiKey = apiKey;
    this.uid = null;
    this.serverVersion = null;
    this._fields = new Map();
    this._rpcId = 0;
  }

  async rpc(service, method, args) {
    const res = await fetch(this.url + '/jsonrpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'call',
        id: ++this._rpcId,
        params: { service, method, args },
      }),
    });
    if (!res.ok) throw new Error(`Odoo HTTP ${res.status} sur ${this.url}/jsonrpc`);
    const data = await res.json();
    if (data.error) {
      const d = data.error.data || {};
      throw new Error('Odoo : ' + (d.message || data.error.message || 'erreur inconnue'));
    }
    return data.result;
  }

  async connect() {
    const v = await this.rpc('common', 'version', []);
    this.serverVersion = v && v.server_version ? String(v.server_version) : null;
    this.uid = await this.rpc('common', 'authenticate', [this.db, this.login, this.apiKey, {}]);
    if (!this.uid) throw new Error('Authentification Odoo refusée — vérifier ODOO_DB, ODOO_LOGIN et ODOO_API_KEY');
    return this;
  }

  execute(model, method, args = [], kwargs = {}) {
    return this.rpc('object', 'execute_kw', [this.db, this.uid, this.apiKey, model, method, args, kwargs]);
  }

  searchRead(model, domain, fields, kwargs = {}) {
    return this.execute(model, 'search_read', [domain], { fields, ...kwargs });
  }

  read(model, ids, fields) {
    const unique = [...new Set(ids)].filter(Boolean);
    if (!unique.length) return Promise.resolve([]);
    return this.execute(model, 'read', [unique], { fields });
  }

  /** Noms de champs existants sur un modèle — pour s'adapter à la version d'Odoo. */
  async fieldNames(model) {
    if (!this._fields.has(model)) {
      const fg = await this.execute(model, 'fields_get', [], { attributes: ['type'] });
      this._fields.set(model, new Set(Object.keys(fg)));
    }
    return this._fields.get(model);
  }
}

module.exports = { OdooClient };
