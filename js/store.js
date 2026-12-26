'use strict';
// Persistencia: base de datos privada de la página; si no existe, almacenamiento del navegador.
const DEFAULT_SETTINGS = () => ({name:'', height:'', birth:'', unit:'kg', weeklyGoal:4, reviewEvery:2, stallSessions:4,
  nWeekly:true, nImprove:true, nStall:true, sound:true, vibrate:true, defaultRest:90, onboarded:false});
const S = {profile:{username:'', sports:[], goal:'', photo:''}, settings:DEFAULT_SETTINGS(), plan:{routines:[], week:Array(7).fill('rest'), overrides:{}},
  library:{custom:[], edits:{}, hidden:[], favs:[]}, goals:{list:[]}, body:{entries:[], photos:[]}, recs:{next:{}, log:[]},
  workouts:[], active:null, edit:null};
const DOCS = ['profile','settings','plan','library','goals','body','recs','active'];

const Store = {
  db:null, base:'', mode:'local', chains:{}, timers:{}, loadError:null,
  async init() {
    try {
      if (Cloud.cfg) { this.db = Cloud.db(); this.base = 'u'; this.mode = 'db'; }
      else if (window.claude && window.claude.use) {
        const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        const id = user && await user.id();
        if (db && id) { this.db = db; this.base = 'data/users/' + id; this.mode = 'db'; }
      }
    } catch (e) { console.warn(e); }
    await this.load();
  },
  local(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem('forja:'+k));
      v === null ? localStorage.removeItem('forja:'+k) : localStorage.setItem('forja:'+k, JSON.stringify(v));
      return true;
    } catch (e) { return v === undefined ? null : false; }
  },
  coll() { return this.db.collection(this.base + '/lists/workouts'); },
  async load() {
    this.loadError = null;
    const apply = (k, v) => {
      if (!v) return;
      if (k === 'active') S.active = v.w || null;
      else S[k] = Object.assign(k === 'settings' ? DEFAULT_SETTINGS() : {...S[k]}, v);
    };
    if (this.mode === 'db') {
      try {
        const snaps = await Promise.all(DOCS.map(k => this.db.doc(this.base + '/' + k).get()));
        const list = await this.coll().get();
        snaps.forEach((s, i) => s.exists && apply(DOCS[i], structuredClone(s.data())));
        S.workouts = list.docs.map(d => structuredClone(d.data()));
        // Borrador local más reciente que el de la nube (sin cobertura en el gimnasio)
        const l = this.local('active');
        if (l && l.w && (!S.active || (l.w.updated||0) > (S.active.updated||0)) && !S.workouts.some(w => w.id === l.w.id)) S.active = l.w;
      } catch (e) { console.error(e); this.loadError = e; }
    } else {
      DOCS.forEach(k => apply(k, this.local(k)));
      S.workouts = this.local('workouts') || [];
    }
    this.sort();
  },
  sort() { S.workouts.sort((a,b) => a.date.localeCompare(b.date) || (a.start||0)-(b.start||0)); },
  fail(e) {
    console.error(e);
    toast(e && e.code === 'quota_exceeded' ? 'No queda espacio. Borra datos antiguos o exporta una copia.' : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.');
  },
  // Una escritura cada vez por documento
  queue(key, fn) {
    this.chains[key] = (this.chains[key] || Promise.resolve()).then(fn).catch(async e => {
      if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, 900)); try { return await fn(); } catch (e2) { e = e2; } }
      this.fail(e);
    });
    return this.chains[key];
  },
  payload(k) { return k === 'active' ? {w:S.active} : S[k]; },
  save(k) {
    if (this.loadError) return toast('No se guarda: primero hay que recargar tus datos.');
    if (this.mode === 'db') return this.queue(k, () => this.db.doc(this.base + '/' + k).set(structuredClone(this.payload(k))));
    if (!this.local(k, this.payload(k))) toast('El navegador no permite guardar datos.');
  },
  saveDraft() {
    if (S.active) S.active.updated = Date.now();
    this.local('active', {w:S.active});
    clearTimeout(this.timers.active);
    if (this.mode === 'db') this.timers.active = setTimeout(() => this.save('active'), 1500);
  },
  putWorkout(w) {
    if (this.loadError) return toast('No se guarda: primero hay que recargar tus datos.');
    const i = S.workouts.findIndex(x => x.id === w.id);
    i < 0 ? S.workouts.push(w) : S.workouts[i] = w;
    this.sort();
    if (typeof rankStale === 'function') rankStale();
    if (this.mode === 'db') return this.queue(w.id, () => this.coll().doc(w.id).set(structuredClone(w)));
    if (!this.local('workouts', S.workouts)) toast('El navegador no permite guardar datos.');
  },
  removeWorkout(id) {
    S.workouts = S.workouts.filter(w => w.id !== id);
    if (typeof rankStale === 'function') rankStale();
    if (this.mode === 'db') return this.queue(id, () => this.coll().doc(id).delete());
    this.local('workouts', S.workouts);
  }
};
