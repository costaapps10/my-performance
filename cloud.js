'use strict';
// Versión publicada: cuentas y datos en Supabase mediante su API REST (sin librerías)
const Cloud = {
  cfg:window.MP_CONFIG && window.MP_CONFIG.url && window.MP_CONFIG.key ? window.MP_CONFIG : null,
  session:null,
  ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } },
  async raw(path, {method = 'GET', body, headers = {}, token} = {}) {
    const r = await fetch(this.cfg.url.replace(/\/$/,'') + path, {method, headers:{apikey:this.cfg.key, 'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {}), ...headers}, body:body === undefined ? undefined : JSON.stringify(body)});
    const text = await r.text(); let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = {message:text.slice(0,120)}; }
    if (!r.ok) throw Object.assign(new Error(data?.msg || data?.message || data?.error_description || 'Error '+r.status), {status:r.status, code:data?.error_code || data?.code});
    return data;
  },
  keep(d) { this.session = d && {token:d.access_token, refresh:d.refresh_token, uid:d.user.id, email:d.user.email, until:Date.now() + (d.expires_in || 3600)*1000}; this.ls('mp:session', this.session); },
  async token() {
    const s = this.session; if (!s) throw new Error('Sin sesión');
    if (Date.now() > s.until - 60000) {
      this.refreshing ||= this.raw('/auth/v1/token?grant_type=refresh_token', {method:'POST', body:{refresh_token:s.refresh}}).then(d => this.keep(d))
        // Sesión caducada: se vuelve a pedir el acceso; los cambios pendientes se conservan
        .catch(e => { if (e.status === 400 || e.status === 401) { this.keep(null); location.reload(); } throw e; }).finally(() => this.refreshing = null);
      await this.refreshing;
    }
    return this.session.token;
  },
  async api(path, o = {}) { return this.raw('/rest/v1/' + path, {...o, token:await this.token()}); },
  rpc(name, args = {}) { return this.api('rpc/'+name, {method:'POST', body:args}); },
  // Entrar (inicio de sesión) y Crear cuenta (signUp) son peticiones distintas de Supabase Auth
  async signIn(email, password) {
    this.start(await this.raw('/auth/v1/token?grant_type=password', {method:'POST', body:{email, password}}));
  },
  // Devuelve 'dentro', 'confirmar' (correo enviado) o 'existe'
  async signUp(email, password) {
    const d = await this.raw('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), {method:'POST', body:{email, password}});
    if (d.access_token) { this.start(d); return 'dentro'; }
    // Con la confirmación activada, un correo ya registrado devuelve un usuario sin identidades
    return (d.identities || d.user?.identities)?.length === 0 ? 'existe' : 'confirmar';
  },
  resend(email) { return this.raw('/auth/v1/resend?redirect_to=' + encodeURIComponent(location.origin + location.pathname), {method:'POST', body:{type:'signup', email}}); },
  start(d) {
    // Si en este dispositivo había otra cuenta, no se mezclan sus datos
    if (this.ls('mp:owner') && this.ls('mp:owner') !== d.user.id) { this.ls('mp:cache', null); this.ls('mp:outbox', null); try { ['active','run'].forEach(k => localStorage.removeItem('forja:'+k)); } catch (e) {} }
    this.ls('mp:owner', d.user.id); this.keep(d);
  },
  pending() { return Object.keys(this.ls('mp:outbox') || {}).length; },
  // Prueba real: escribe un dato, lo vuelve a leer y lo borra
  async test() {
    const mark = uid();
    await this.rpc('save_doc', {p_path:'u/_prueba', p_data:{mark}});
    const rows = await this.api('rpc/load_docs?path=eq.u%2F_prueba', {method:'POST', body:{}});
    await this.rpc('save_doc', {p_path:'u/_prueba', p_data:null});
    if (rows.find(r => r.path === 'u/_prueba')?.data.mark !== mark) throw new Error('el dato leído no coincide');
  },
  async signOut() {
    await this.flush();
    if (this.pending()) return false;
    try { await this.raw('/auth/v1/logout?scope=local', {method:'POST', token:await this.token()}); } catch (e) { console.warn(e); }
    ['mp:session','mp:cache','mp:owner','forja:active','forja:run'].forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
    this.session = null; return true;
  },
  // Cambios pendientes de subir: sobreviven sin cobertura y al cerrar la app
  put(path, data) {
    const c = this.ls('mp:cache') || {}, o = this.ls('mp:outbox') || {};
    data === null ? delete c[path] : c[path] = data;
    o[path] = {data, v:uid()};
    this.ls('mp:cache', c); this.ls('mp:outbox', o);
    return this.flush();
  },
  flush() {
    return this.flushing = (this.flushing || Promise.resolve()).then(async () => {
      for (const [path, item] of Object.entries(this.ls('mp:outbox') || {})) {
        try {
          await this.rpc('save_doc', {p_path:path, p_data:item.data});
          const o = this.ls('mp:outbox') || {}; if (o[path]?.v === item.v) { delete o[path]; this.ls('mp:outbox', o); }
        } catch (e) {
          console.warn('Pendiente de sincronizar', path, e.message); this.lastError = e.message;
          // Un dato rechazado no bloquea al resto; sin conexión o sin sesión, se para y se reintenta después
          if (!(e.status >= 400 && e.status < 500) || e.status === 401 || e.status === 429) return;
        }
      }
    });
  },
  // Misma interfaz que la base de datos que ya usaba la app
  async all() {
    await this.flush();
    let c;
    try {
      const rows = [];
      // La API devuelve como máximo 1000 filas por petición
      for (let from = 0; ; from += 1000) { const page = await this.api('rpc/load_docs?order=path&limit=1000&offset='+from, {method:'POST', body:{}}); rows.push(...page); if (page.length < 1000) break; }
      c = Object.fromEntries(rows.map(r => [r.path, r.data]));
      for (const [p, i] of Object.entries(this.ls('mp:outbox') || {})) i.data === null ? delete c[p] : c[p] = i.data;
      this.ls('mp:cache', c);
    } catch (e) { c = this.ls('mp:cache'); if (!c) throw e; }
    return c;
  },
  db() {
    let pending;
    const all = () => pending ||= this.all().finally(() => setTimeout(() => pending = null, 0));
    const doc = path => ({get:async () => { const c = await all(); return {exists:path in c, data:() => c[path]}; }, set:d => this.put(path, d), delete:() => this.put(path, null)});
    return {doc, collection:base => ({doc:id => doc(base+'/'+id), get:async () => ({docs:Object.entries(await all()).filter(([p]) => p.startsWith(base+'/')).map(([,d]) => ({data:() => d}))})})};
  }
};
if (Cloud.cfg) { Cloud.session = Cloud.ls('mp:session'); addEventListener('online', () => Cloud.session && Cloud.flush()); }
