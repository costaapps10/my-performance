'use strict';
// Navegación, acciones y arranque
let Assets = null, Downloads = null, route = 'inicio';
const NAV = [['inicio','Inicio'],['calendario','Calendario'],['entrenar','Entrenar'],['running','Running'],['community','Community'],['progreso','Progreso',1],['informes','Informes',1],['rutinas','Rutinas',1],['ejercicios','Ejercicios',1],['objetivos','Objetivos',1],['cuerpo','Cuerpo',1],['ajustes','Perfil',1],['mas','Más',2]];

function render() {
  const app = $('#app');
  if (Cloud.cfg && !Cloud.session) return;
  if (Store.loadError) { app.innerHTML = `<main><div class="page">${card('No se han podido cargar tus datos', `<p class="mut">Tus entrenamientos siguen guardados. Comprueba la conexión.</p>${btn('Reintentar','reload',{},'pri')}`)}</div></main>`; return; }
  if (!UI.started && !S.active) return welcome();
  document.body.dataset.route = S.settings.onboarded ? route : 'bienvenida';
  if (!S.settings.onboarded) return onboarding();
  const view = Views[route] || Views.inicio;
  app.innerHTML = `<div class="shell"><nav aria-label="Principal"><div class="brand desk"><img src="brand/mp.svg" alt=""><span><i>MY</i> PERFORMANCE</span></div>${NAV.map(([k,l,t]) => `<a href="#${k}" class="${route===k?'on':''} ${t===1?'desk':t===2?'tab-only':''}">${icon(k)}<span>${l}${k==='entrenar'&&S.active?' ●':''}</span></a>`).join('')}</nav>
  <main><div class="page" ${route === app.dataset.route ? 'style="animation:none"' : ''}>${Store.mode === 'local' ? '<p class="note warn">No hay conexión con la base de datos: los datos se guardan solo en este navegador. Haz copias desde Ajustes.</p>' : ''}${view()}</div></main></div>`;
  app.dataset.route = route;
  if (route === 'running') Run.paint();
}
function welcome() {
  document.body.dataset.route = 'bienvenida';
  $('#app').innerHTML = `<main class="welcome"><img src="brand/logo-oscuro.svg" alt="My Performance"><p class="slogan">TU OBJETIVO. TU PROGRESO.<br><span class="acc">TU MEJOR VERSIÓN.</span></p><p class="words">ENTRENA · REGISTRA · PROGRESA · SUPÉRATE</p>${btn('Comenzar','begin',{},'pri big')}</main>`;
}
function onboarding() {
  $('#app').innerHTML = `<main><div class="page" style="max-width:560px"><div class="brand"><img src="brand/mp.svg" alt=""><span><i>MY</i> PERFORMANCE</span></div><h1>Tu entrenador de bolsillo</h1><p class="mut">Configura lo básico. Todo se puede cambiar después.</p>
  <form id="onboard" class="card"><label>Cómo te llamas (opcional)<input name="name" maxlength="40"></label><label>Unidad de peso<select name="unit">${opts([['kg','Kilos (kg)'],['lb','Libras (lb)']])}</select></label><label>Días de gimnasio por semana<input name="goal" type="number" min="1" max="7" value="4" required></label>
  <label class="check"><input type="checkbox" name="plan" checked>Cargar mi semana: pecho y tríceps, espalda y bíceps, piernas, hombros y abdominales</label><button class="pri big">Empezar</button></form>
  <p class="small mut">Las rutinas son una plantilla editable. No se crea ningún entrenamiento ni estadística de ejemplo.</p></div></main>`;
}
function nav(to) { if (location.hash === '#'+to) { route = to; render(); } else location.hash = to; }
addEventListener('hashchange', () => { route = location.hash.slice(1) || 'inicio'; closeModal(); render(); scrollTo(0,0); });

function viewWorkout(id) {
  const w = S.workouts.find(x => x.id === id); if (!w) return;
  if (w.sport) return modal(w.name, `<p class="mut">${fdate(w.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p><p>${cardioText(w)}</p>${routeMap(routeOf(w))}<p class="small mut">${[w.time && 'Salida '+esc(w.time), w.vmax && `máx. ${num(w.vmax)} km/h`, w.elevUp != null && `+${w.elevUp} m`, w.elevDown != null && `−${w.elevDown} m`, w.kcal && `${w.kcal} kcal aprox.`, w.feel && `sensación ${esc(w.feel)}/5`].filter(Boolean).join(' · ')}</p>${w.notes ? `<p class="small">${esc(w.notes)}</p>` : ''}
  <div class="row">${Cloud.cfg ? btn('Publicar','s-publish',{id},'pri sm') : ''}${btn('Compartir','share',{id},'pri sm')}${btn('Editar','cardio',{id},'sm')}${btn('Eliminar','w-del',{id},'sm danger')}</div>`);
  modal(w.name, `<p class="mut">${fdate(w.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · ${w.duration ? hm(w.duration) : 'sin duración'} · ${fvol(volume(w))}${w.energy ? ` · energía ${esc(w.energy)}/5` : ''}</p>
  <div class="list">${w.exercises.map(e => `<div class="item"><div><b>${esc(exById(e.exId).name)}</b><div class="small">${setsOf(e).map(s => `${num(toU(s.w))} ${S.settings.unit} × ${s.r}`).join(' · ')}</div><div class="small mut">${e.technique ? 'Técnica '+esc(e.technique)+'. ' : ''}${esc(e.note)}</div></div></div>`).join('') || empty('Solo asistencia.')}</div>
  ${w.fatigue ? `<p class="small">Fatiga o molestias: ${esc(w.fatigue)}</p>` : ''}${w.notes ? `<p class="small">${esc(w.notes)}</p>` : ''}
  <label>Cambiar de fecha<input type="date" id="mv" value="${w.date}" max="${today()}"></label>
  <div class="row">${btn('Compartir','share',{id},'pri sm')}${btn('Mover','w-move',{id},'sm')}${btn('Editar','w-edit',{id},'sm')}${btn('Duplicar hoy','dup',{id},'sm')}${btn('Eliminar','w-del',{id},'sm danger')}</div>`);
}
function dayModal(d) {
  const done = live().filter(w => w.date === d), p = plannedOn(d), r = routineById(p);
  modal(fdate(d,{weekday:'long',day:'numeric',month:'long'}), `<div class="list">${done.map(workoutRow).join('')}</div>
  <label>Plan para este día<select id="dayplan">${opts([['rest','Descanso'],['optional','Opcional'],...S.plan.routines.map(x=>[x.id,x.name])], p)}</select></label>
  <div class="row">${btn('Guardar plan','day-set',{d},'sm')}</div>
  ${r ? `<label>Mover esta rutina a otra fecha<input type="date" id="mvto" min="${today()}"></label><div class="row">${btn('Mover','day-move',{d},'sm')}</div>` : ''}
  <div class="row">${d === today() ? btn('Entrenar ahora','start',{r:r?r.id:''},'pri') : ''}${d <= today() ? btn('Registrar series','manual',{d, r:r?r.id:''}) + btn('Marcar solo asistencia','attend',{d}) : ''}</div>`);
}
const download = async (filename, data) => {
  if (!Downloads) return toast('Las descargas no están disponibles en esta vista.');
  try { await Downloads.save({filename, data}); } catch (e) { if (e.code !== 'declined') toast('No se pudo descargar.'); }
};
function exportCSV() {
  if (!live().length) return toast('No hay entrenamientos que exportar.');
  // Separador ; y coma decimal, como espera Excel en español
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g,'""') + '"'; };
  const n = v => String(v).replace('.', ',');
  const rows = [['Fecha','Entrenamiento','Ejercicio','Grupo','Máquina','Serie',`Peso (${S.settings.unit})`,'Repeticiones','Descanso (s)','Técnica','Comentario','Duración (min)','Distancia (km)'].map(q).join(';')];
  live().forEach(w => (w.exercises.length ? w.exercises : [null]).forEach(e => (e ? setsOf(e) : [null]).forEach((s,i) => rows.push([q(w.date),q(w.name),q(e&&exById(e.exId).name),q(e&&exById(e.exId).muscle),q(e&&exById(e.exId).machine),e?i+1:'',s?n(toU(s.w)):'',s?s.r:'',e?e.rest:'',q(e&&e.technique),q(e&&e.note),Math.round((w.duration||0)/60),w.km?n(w.km):''].join(';')))));
  download(`my-performance-entrenamientos-${today()}.csv`, '\ufeff' + rows.join('\r\n'));
}
const BK = ['profile','settings','plan','library','goals','body','recs','workouts'];
async function restore(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
    if (!['forja','myperformance'].includes(data.app) || !Array.isArray(data.workouts) || !data.settings || !Array.isArray(data.plan?.routines)) throw 0;
    if (!data.workouts.every(w => /^[\w-]{1,40}$/.test(w.id) && /^\d{4}-\d{2}-\d{2}$/.test(w.date) && typeof w.name === 'string' && Array.isArray(w.exercises))) throw 0;
  } catch (e) { return toast('El archivo no es una copia válida de My Performance.'); }
  confirmBox('Restaurar copia', `Contiene ${data.workouts.length} entrenamientos. Se añadirán a los actuales junto con rutinas, ejercicios, ajustes y medidas. Lo repetido se actualiza con la copia; no se borra nada.`, 'Restaurar', async () => {
    await importData(data, true);
    toast('Copia restaurada.'); render();
  });
}

const A = {
  ...SOCIAL_ACTIONS, ...REWARD_ACTIONS,
  'run-start':() => Run.start(), 'run-pause':() => Run.pause(), 'run-stop':() => Run.stop(),
  'run-discard':() => confirmBox('Descartar carrera', 'Se perderá el recorrido.', 'Descartar', () => { Run.clear(); render(); }),
  'run-fav':d => { const w = S.workouts.find(x => x.id === d.id); Store.putWorkout({...w, fav:!w.fav}); render(); },
  begin:() => { UI.started = true; try { sessionStorage.setItem('mp:on','1'); } catch (e) {} render(); },
  profile:profileForm, cardio:d => { closeModal(); cardioForm(d.id); },
  share:d => shareWorkout(d.id), 'share-routine':() => shareRoutine($('#shr').value),
  'share-png':() => download(`my-performance-${today()}.png`, shareData.blob),
  'share-copy':async () => { try { await navigator.clipboard.writeText(shareData.text); toast('Texto copiado.'); } catch (e) { modal('Copia el texto', `<textarea rows="10" readonly>${esc(shareData.text)}</textarea>`); $('#modal textarea').select(); } },
  act:d => { UI.act = d.v; render(); },
  close:closeModal, reload:async () => { await Store.load(); render(); },
  go:d => nav(d.to), day:d => dayModal(d.d), view:d => viewWorkout(d.id),
  month:d => { const [y,m] = UI.month.split('-').map(Number); UI.month = iso(new Date(y, m-1+Number(d.n), 1)).slice(0,7); render(); },
  report:d => { UI.report = d.v; UI.offset = 0; render(); }, offset:d => { UI.offset = Math.min(0, UI.offset+Number(d.n)); render(); },
  start:d => startLive(routineById(d.r)), manual:d => startManual(d.d, routineById(d.r)),
  dup:d => startLive(S.workouts.find(w => w.id === d.id)),
  attend:d => { const x = draftFrom(null, d.d); x.name = 'Asistencia'; reward(() => Store.putWorkout(x)); closeModal(); render(); toast('Día marcado.'); },
  'day-set':d => { S.plan.overrides[d.d] = $('#dayplan').value; Store.save('plan'); closeModal(); render(); },
  'day-move':d => { const to = $('#mvto').value; if (!to || to === d.d) return toast('Elige otra fecha.'); S.plan.overrides[to] = plannedOn(d.d); S.plan.overrides[d.d] = 'rest'; Store.save('plan'); closeModal(); render(); toast('Sesión movida.'); },
  'w-move':d => { const v = $('#mv').value; if (!v || v > today()) return toast('Elige una fecha válida.'); Store.putWorkout({...S.workouts.find(w=>w.id===d.id), date:v}); closeModal(); render(); },
  'w-edit':d => { const w = structuredClone(S.workouts.find(x=>x.id===d.id)); w.exercises.forEach(e => e.note ||= ''); S.edit = w; closeModal(); nav('editar'); },
  'w-del':d => { Store.putWorkout({...S.workouts.find(w=>w.id===d.id), deleted:true}); closeModal(); render(); toast('En la papelera (Ajustes).'); },
  'restore-w':d => { const w = {...S.workouts.find(x=>x.id===d.id)}; delete w.deleted; Store.putWorkout(w); render(); },
  purge:d => confirmBox('Borrar definitivamente', 'No se podrá recuperar.', 'Borrar', () => { Store.removeWorkout(d.id); render(); }),
  set:d => {
    const e = draftFor(d.k).exercises[d.i], s = e.sets[d.j];
    if (!s.done && (!(s.r >= 1) || !(s.w >= 0) && s.w !== null)) return toast('Escribe las repeticiones.');
    s.w ??= 0; s.done = !s.done; touched(d.k); render();
    if (s.done && d.k === 'a') startRest(e.rest);
  },
  'set-add':d => { const e = draftFor(d.k).exercises[d.i], l = e.sets[e.sets.length-1]; e.sets.push({w:l?l.w:null, r:l?l.r:null, done:false}); touched(d.k); render(); },
  'set-remove':d => { draftFor(d.k).exercises[d.i].sets.splice(d.j,1); touched(d.k); render(); },
  'ex-remove':d => confirmBox('Quitar ejercicio', 'Se quitará de este entrenamiento.', 'Quitar', () => { draftFor(d.k).exercises.splice(d.i,1); touched(d.k); render(); }),
  'ex-up':d => { const l = draftFor(d.k).exercises, i = Number(d.i); [l[i-1], l[i]] = [l[i], l[i-1]]; touched(d.k); render(); },
  pick:d => pickExercise({k:d.k}),
  'ex-swap':d => pickExercise({k:d.k, swap:Number(d.i)}),
  'ex-dup':d => duplicateExercise(d.id),
  'day-muscles':d => dayMusclesForm(Number(d.i)),
  finish:d => finish(d.k),
  discard:d => confirmBox('Descartar', 'Se perderán los cambios de este entrenamiento.', 'Descartar', () => { if (d.k === 'a') { S.active = null; clearTimeout(Store.timers.active); Store.local('active',null); Store.save('active'); stopRest(); } else S.edit = null; nav('inicio'); }),
  rest:d => startRest(Number(d.s)), 'rest-stop':stopRest, 'rest-add':() => { restEnd += 15000; paintRest(); },
  'rest-custom':() => formModal('Descanso personalizado', [{name:'s',label:'Segundos',type:'number',step:1,min:5,max:900,required:true,value:150}], v => startRest(v.s), 'Iniciar'),
  rec:d => {
    const p = progression(d.ex); if (!p) return;
    S.recs.log.push({exId:d.ex, key:p.key, from:p.from, to:p.to, status:d.v, date:today()});
    if (d.v === 'ok') {
      S.recs.next[d.ex] = p.to;
      if (S.active) { S.active.exercises.filter(e => e.exId === d.ex).forEach(e => e.sets.forEach(s => { if (!s.done) s.w = p.to; })); Store.saveDraft(); }
    }
    Store.save('recs'); render(); toast(d.v === 'ok' ? 'Se rellenará en tu próxima sesión.' : 'Recomendación descartada.');
  },
  routine:d => { const r = routineById(d.id); formModal(r ? 'Editar rutina' : 'Nueva rutina', [{name:'name',label:'Nombre',required:true,value:r?.name || ''},
    ...MUSCLES.map((m,i) => ({name:'m'+i,label:m,type:'check',value:r?.muscles?.includes(m)}))], v => {
    const muscles = MUSCLES.filter((_,i) => v['m'+i]);
    if (r) Object.assign(r, {name:v.name, muscles});
    else S.plan.routines.push({id:'r'+uid(), name:v.name, muscles, items:muscles.flatMap(m => visibleExercises().filter(e => e.muscle === m).slice(0,2).map(e => item(e.id, 3, 12, S.settings.defaultRest)))});
    Store.save('plan');
  }); },
  'routine-dup':d => { const r = structuredClone(routineById(d.id)); r.id = 'r'+uid(); r.name += ' (copia)'; S.plan.routines.push(r); Store.save('plan'); render(); },
  'routine-del':d => confirmBox('Eliminar rutina', 'Tus entrenamientos anteriores se conservan.', 'Eliminar', () => { S.plan.routines = S.plan.routines.filter(r => r.id !== d.id); S.plan.week = S.plan.week.map(x => x === d.id ? 'rest' : x); for (const k in S.plan.overrides) if (S.plan.overrides[k] === d.id) S.plan.overrides[k] = 'rest'; Store.save('plan'); render(); }),
  ritem:d => Number(d.i) < 0 ? pickExercise({r:d.r}) : routineItemForm(d.r, Number(d.i)),
  'ritem-up':d => { const l = routineById(d.r).items, i = Number(d.i); if (i) { [l[i-1],l[i]] = [l[i],l[i-1]]; Store.save('plan'); render(); } },
  fav:d => { const f = S.library.favs, i = f.indexOf(d.id); i < 0 ? f.push(d.id) : f.splice(i,1); Store.save('library'); render(); },
  'ex-edit':d => exerciseForm(d.id || null),
  'ex-info':d => { const e = exById(d.id), r = records(d.id); modal(e.name, `<p><span class="pill b">${esc(e.muscle)}</span> <span class="pill">${esc(e.machine)}</span></p><p>${esc(e.desc) || '<span class="mut">Sin explicación.</span>'}</p><p class="mut small">${r ? `Récord: ${fw(r.weight.top)} · 1RM estimado ${fw(r.e1.score)}` : 'Sin registros todavía.'}</p>${btn('Eliminar ejercicio','ex-del',{id:d.id},'sm danger')}`); },
  'ex-del':d => confirmBox('Eliminar ejercicio', 'Deja de aparecer en la biblioteca y en las rutinas. El historial se conserva.', 'Eliminar', () => { S.library.hidden.push(d.id); S.plan.routines.forEach(r => r.items = r.items.filter(i => i.exId !== d.id)); Store.save('library'); Store.save('plan'); render(); }),
  goal:d => {
    const ex = visibleExercises().map(e=>[e.id,e.name]);
    formModal('Nuevo objetivo', [{name:'type',label:'Tipo',type:'select',options:Object.entries(GOAL_TYPES),value:d?.kind},{name:'exId',label:'Ejercicio (si el tipo lo usa)',type:'select',options:ex},{name:'target',label:`Meta: días, récords, repeticiones o peso en ${S.settings.unit}`,type:'number',min:0.5,max:2000,value:''}], v => {
      if (['days','weight','reps','prs','run_dist','run_month','run_pace','run_best'].includes(v.type) && !(v.target > 0)) { toast('Indica la meta.'); return false; }
      if (v.type === 'days' && v.target > 7) { toast('Máximo 7 días.'); return false; }
      if (v.type === 'weight') v.target = fromU(v.target);
      S.goals.list.push({id:uid(), since:today(), ...v}); Store.save('goals');
    });
  },
  'goal-del':d => confirmBox('Eliminar objetivo', 'Se borrará el objetivo, no tus entrenamientos.', 'Eliminar', () => { S.goals.list = S.goals.list.filter(g => g.id !== d.id); Store.save('goals'); render(); }),
  body:() => {
    const u = S.settings.unit, m = (name,label) => ({name,label,type:'number',min:1,max:700});
    formModal('Registrar medidas', [{name:'date',label:'Fecha',type:'date',required:true,value:today(),max:today()},m('weight',`Peso corporal (${u})`),m('chest','Pecho (cm)'),m('waist','Cintura (cm)'),m('hips','Cadera (cm)'),m('arm','Brazo (cm)'),m('thigh','Muslo (cm)')], v => {
      if (!['weight','chest','waist','hips','arm','thigh'].some(k => v[k])) { toast('Rellena al menos un dato.'); return false; }
      if (v.weight) v.weight = fromU(v.weight);
      S.body.entries.push({id:uid(), ...v}); Store.save('body');
    });
  },
  'body-del':d => confirmBox('Eliminar registro', 'No se puede deshacer.', 'Eliminar', () => { S.body.entries = S.body.entries.filter(x => x.id !== d.id); Store.save('body'); render(); }),
  'photo-del':d => confirmBox('Borrar foto', 'No se puede deshacer.', 'Borrar', async () => { try { await Assets.delete(d.id); } catch (e) { return toast('No se pudo borrar.'); } S.body.photos = S.body.photos.filter(p => p.id !== d.id); Store.save('body'); render(); }),
  logout:async () => { if (!await Cloud.signOut()) return toast('Hay cambios sin subir. Conéctate a internet antes de salir.'); location.reload(); },
  'delete-account':() => confirmBox('Eliminar cuenta', 'Se borran para siempre tu cuenta, entrenamientos y publicaciones.', 'Eliminar todo', async () => {
    try { await Cloud.rpc('delete_my_account'); } catch (e) { return toast('No se pudo eliminar: '+e.message); }
    try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} location.reload();
  }),
  'cloud-test':async () => {
    try { await Cloud.flush(); await Cloud.test(); toast('Conexión correcta: se ha escrito y leído en Supabase.'); }
    catch (e) { toast('Sin conexión con Supabase: '+e.message); }
  },
  'cloud-sync':async () => { await Cloud.flush(); render(); toast(Cloud.pending() ? 'Aún hay cambios sin subir: '+(Cloud.lastError || 'sin conexión') : 'Todo sincronizado.'); },
  csv:exportCSV,
  backup:() => download(`my-performance-copia-${today()}.json`, JSON.stringify({app:'myperformance', version:2, ...Object.fromEntries(BK.map(k => [k, S[k]]))}))
};

addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]');
  if (b) return A[b.dataset.a]?.({...b.dataset});
  if (ev.target.classList.contains('veil')) closeModal();
});
addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
addEventListener('input', ev => {
  const t = ev.target, d = t.dataset;
  if (d.i === 'q') { UI.q = t.value; $('#exlist').innerHTML = exerciseRows(); return; }
  if (d.set) { const s = draftFor(d.k).exercises[d.i].sets[d.j]; const v = t.value === '' ? null : Math.max(0, Number(t.value)); s[d.set] = v === null ? null : d.set === 'w' ? fromU(v) : Math.round(v); touched(d.k); }
  if (d.ex) { const e = draftFor(d.k).exercises[d.i]; e[d.ex] = t.type === 'checkbox' ? t.checked : d.ex === 'rest' ? Number(t.value) : t.value; touched(d.k); }
  if (d.w) { draftFor(d.k)[d.w] = d.w === 'duration' ? Number(t.value)*60 : t.value; touched(d.k); }
});
addEventListener('change', async ev => {
  const t = ev.target, c = t.dataset.c; if (!c) return;
  if (c === 'week') { S.plan.week[t.dataset.i] = t.value; Store.save('plan'); toast('Semana actualizada.'); return; }
  if (c === 'restore') { if (t.files[0]) restore(t.files[0]); t.value = ''; return; }
  if (c === 'avatar') {
    const f = t.files[0]; if (!f) return;
    try {
      const img = await createImageBitmap(f), side = Math.min(img.width, img.height), cv = document.createElement('canvas');
      cv.width = cv.height = 320; cv.getContext('2d').drawImage(img, (img.width-side)/2, (img.height-side)/2, side, side, 0, 0, 320, 320);
      const up = await Assets.upload(await new Promise(r => cv.toBlob(r, 'image/jpeg', .85)));
      const old = S.profile.photo; S.profile.photo = up.id; Store.save('profile'); render();
      if (old) Assets.delete(old).catch(() => {});
    } catch (e) { console.error(e); toast('No se pudo subir la foto.'); }
    return;
  }
  if (c === 'photo') {
    const f = t.files[0]; if (!f) return;
    try {
      const img = await createImageBitmap(f), k = Math.min(1, 1280/Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = img.width*k; cv.height = img.height*k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .85));
      toast('Subiendo foto…');
      const up = await Assets.upload(blob);
      S.body.photos.unshift({id:up.id, date:today()}); Store.save('body'); render();
    } catch (e) { console.error(e); toast('No se pudo subir la foto.'); }
    return;
  }
  UI[c] = t.type === 'checkbox' ? t.checked : c === 'range' ? Number(t.value) : t.value; render();
});
addEventListener('submit', ev => {
  const f = ev.target;
  if (f.id === 'onboard') {
    ev.preventDefault();
    const goal = Number(f.elements.goal.value);
    Object.assign(S.settings, {name:f.elements.name.value.trim(), unit:f.elements.unit.value, weeklyGoal:goal, onboarded:true});
    if (f.elements.plan.checked) { S.plan = examplePlan(); Store.save('plan'); }
    S.goals.list = [{id:uid(), type:'days', target:goal}]; Store.save('goals'); Store.save('settings'); nav('inicio'); render();
  }
  if (f.id === 'settings') {
    ev.preventDefault();
    const fields = settingsFields(), v = readForm(f, fields); if (!v || !f.reportValidity()) return;
    Object.assign(S.settings, v); Store.save('settings'); render(); toast('Ajustes guardados.');
  }
});
// Al volver a la app, trae cambios hechos en otro dispositivo
let hiddenAt = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hiddenAt = Date.now(); if (S.active) Store.save('active'); return; }
  if (restEnd) paintRest();
  if (S.active) wake();
  if (Cloud.cfg && Cloud.session) Cloud.flush();
  if (Store.mode === 'db' && !Run.d && Date.now()-hiddenAt > 60000 && !S.active && !S.edit && !$('#modal').innerHTML) { await Promise.all(Object.values(Store.chains)); await Store.load(); render(); }
});

async function boot() {
  route = location.hash.slice(1) || 'inicio';
  if (Cloud.cfg && !Cloud.session) return authReturn();
  if (window.MP_CONFIG && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  // Enlace de confirmación del correo: se limpia la dirección
  if (location.hash.includes('access_token=')) { history.replaceState(null, '', location.pathname); route = 'inicio'; }
  await Store.init(); Run.restore(); render(); offerMigration();
  const friend = new URLSearchParams(location.search).get('amigo');
  if (Cloud.cfg && friend && S.settings.onboarded) { history.replaceState(null, '', location.pathname + '#community'); route = 'community'; await socialLoad(); if (Social.data?.me) confirmBox('Invitación', `¿Enviar solicitud de amistad a @${friend}?`, 'Enviar', () => act(() => sendRequest(friend), 'Solicitud enviada.')); }
}
(async () => {
  try { UI.started = sessionStorage.getItem('mp:on') === '1'; } catch (e) {}
  await boot();
  if (window.claude?.use) {
    [Assets, Downloads] = await Promise.all([window.claude.use('assets'), window.claude.use('downloads')]);
    if (route === 'cuerpo' || route === 'community') render();
  } else Downloads = {save:async ({filename, data}) => {
    // Fuera de Claude: hoja de compartir del móvil o descarga normal
    const file = new File([data], filename, {type:filename.endsWith('.png') ? 'image/png' : filename.endsWith('.csv') ? 'text/csv' : 'application/json'});
    if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({files:[file]})) return navigator.share({files:[file]}).catch(() => {});
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }};
})();
