'use strict';
// Une datos de una copia o del almacenamiento del navegador. Nunca borra ni duplica.
function mergeData(data, incomingWins) {
  const byId = (a = [], b = []) => { const m = new Map(a.map(x => [x.id, x])); b.forEach(x => { if (incomingWins || !m.has(x.id)) m.set(x.id, x); }); return [...m.values()]; };
  const pick = (a, b) => incomingWins ? {...a, ...b} : {...b, ...a};
  const fresh = !S.settings.onboarded;
  if (data.settings) S.settings = fresh ? {...S.settings, ...data.settings} : pick(S.settings, data.settings);
  if (data.profile) S.profile = pick(S.profile, data.profile);
  if (data.plan) S.plan = {week:fresh || incomingWins ? data.plan.week || S.plan.week : S.plan.week, overrides:pick(S.plan.overrides, data.plan.overrides), routines:byId(S.plan.routines, data.plan.routines)};
  if (data.library) S.library = {custom:byId(S.library.custom, data.library.custom), edits:pick(S.library.edits, data.library.edits),
    favs:[...new Set([...S.library.favs, ...data.library.favs || []])], hidden:[...new Set([...S.library.hidden, ...data.library.hidden || []])]};
  if (data.goals) { const key = g => [g.type, g.exId, g.target].join(), seen = new Set(S.goals.list.map(key));
    S.goals.list = byId(S.goals.list, (data.goals.list || []).filter(g => !seen.has(key(g)) || S.goals.list.some(x => x.id === g.id))); }
  if (data.body) S.body = {entries:byId(S.body.entries, data.body.entries), photos:byId(S.body.photos, data.body.photos)};
  if (data.recs) S.recs = {next:pick(S.recs.next, data.recs.next), log:[...new Map([...S.recs.log, ...data.recs.log || []].map(x => [x.exId+x.key, x])).values()]};
}
async function importData(data, incomingWins) {
  const keys = ['profile','settings','plan','library','goals','body','recs'];
  mergeData(data, incomingWins);
  keys.forEach(k => Store.save(k));
  const have = new Set(S.workouts.map(w => w.id));
  for (const w of data.workouts || []) if (incomingWins || !have.has(w.id)) await Store.putWorkout(w);
}
// Datos que esta web guardó en el navegador antes de tener cuenta
function localData() {
  const d = {workouts:Store.local('workouts') || []};
  ['profile','settings','plan','library','goals','body','recs'].forEach(k => { const v = Store.local(k); if (v) d[k] = v; });
  return d.workouts.length || d.settings?.onboarded ? d : null;
}
function offerMigration() {
  if (!Cloud.cfg || Store.loadError || Cloud.ls('mp:migrated')) return;
  const data = localData(); if (!data) return;
  confirmBox('Datos en este dispositivo', `Hay ${data.workouts.length} entrenamientos, tus rutinas y ajustes guardados en este navegador. ¿Añadirlos a la cuenta ${Cloud.session.email}? No se borra la copia local.`, 'Añadir a mi cuenta', async () => {
    await importData(data, false); await Promise.all(Object.values(Store.chains)); await Cloud.flush();
    if (Cloud.pending()) toast('Guardado en el móvil. Se subirá al recuperar la conexión.'); else toast('Datos añadidos a tu cuenta.');
    Cloud.ls('mp:migrated', Cloud.session.uid); render();
  });
}
