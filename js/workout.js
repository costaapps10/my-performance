'use strict';
// Editor de entrenamientos (en curso y registro manual) y cronómetros
function lastSession(exId, excludeId) { return exHistory(exId).filter(h => h.wid !== excludeId).pop(); }
function newEntry(exId, sets, reps, rest, weight) {
  const ex = exById(exId), last = lastSession(exId), next = S.recs.next[exId];
  sets ||= last ? last.sets.length : ex.sets || 3; reps ||= (last && last.e.targetReps) || ex.reps || 12;
  const n = sets, start = weight ?? ex.weight ?? null, prefill = true;
  return {exId, name:ex.name, machine:ex.machine, muscle:ex.muscle, rest:rest ?? (last && last.e.rest) ?? ex.rest ?? S.settings.defaultRest,
    targetSets:n, targetReps:reps, technique:'', effort:'', discomfort:false, note:'',
    sets:[...Array(n)].map((_,i) => { const p = prefill && last && (last.sets[i] || last.sets[last.sets.length-1]); return {w:next && prefill ? next : p ? p.w : start, r:next && prefill ? reps : p ? p.r : reps, done:false}; })};
}
function draftFrom(src, date = today()) {
  const d = {id:uid(), date, name:'Sesión libre', routineId:'', start:null, duration:0, energy:'', fatigue:'', notes:'', exercises:[]};
  if (src && src.items) { d.name = src.name; d.routineId = src.id; d.exercises = src.items.map(i => newEntry(i.exId, i.sets, i.reps, i.rest, i.weight)); }
  else if (src) { d.name = src.name; d.routineId = src.routineId; d.exercises = src.exercises.map(e => newEntry(e.exId, e.targetSets, e.targetReps, e.rest)); }
  return d;
}
const draftFor = key => key === 'a' ? S.active : S.edit;
const touched = key => { if (key === 'a') Store.saveDraft(); };
function startLive(src) {
  const go = () => { S.active = draftFrom(src); S.active.start = Date.now(); Store.saveDraft(); wake(); closeModal(); nav('entrenar'); };
  S.active ? confirmBox('Ya hay un entrenamiento abierto', 'Si empiezas otro se descartan las series del actual.', 'Descartar y empezar', go) : go();
}
function startManual(date, src) { S.edit = draftFrom(src, date); closeModal(); nav('editar'); }

function exerciseBlock(e, i, key) {
  const d = draftFor(key), ex = exById(e.exId), last = lastSession(e.exId, d.id), p = last && progression(e.exId), next = S.recs.next[e.exId];
  const k = {k:key, i};
  return `<section class="card"><div class="row between"><div style="min-width:0"><h2>${esc(ex.name)}</h2><p class="small mut">${ex.machine ? esc(ex.machine)+' · ' : ''}objetivo ${e.targetSets} × ${e.targetReps}</p></div><div class="row">${i ? btn('↑','ex-up',k,'sm') : ''}${btn('Cambiar','ex-swap',k,'sm')}${btn('Quitar','ex-remove',k,'sm danger')}</div></div>
  <p class="small">${last ? `<span class="mut">Última vez (${fdate(last.date)}):</span> ${last.sets.map(s => `${num(toU(s.w))}×${s.r}`).join(' · ')} ${S.settings.unit}` : '<span class="mut">Primera vez: aún no hay referencia.</span>'}
  ${next ? `<br><span class="pill g">Objetivo aceptado: ${fw(next)}</span>` : p && p.ready ? `<br><span class="pill g">Puedes probar ${fw(p.to)}</span>` : ''}</p>
  <div class="sets"><span class="h">Serie</span><span class="h">Peso (${S.settings.unit})</span><span class="h">Reps</span><span class="h">Hecha</span><span></span>
  ${e.sets.map((s,j) => `<span class="n">${j+1}</span><input type="number" inputmode="decimal" min="0" max="2200" step="any" data-set="w" data-k="${key}" data-i="${i}" data-j="${j}" value="${s.w === null ? '' : toU(s.w)}" aria-label="Peso serie ${j+1}"><input type="number" inputmode="numeric" min="1" max="999" step="1" data-set="r" data-k="${key}" data-i="${i}" data-j="${j}" value="${s.r ?? ''}" aria-label="Repeticiones serie ${j+1}">${btn('✓','set',{...k,j},'tick'+(s.done?' on':''))}${btn('✕','set-remove',{...k,j},'x')}`).join('')}</div>
  <div class="row">${btn('Añadir serie','set-add',k,'sm')}${key === 'a' ? btn(`Descansar ${e.rest} s`,'rest',{s:e.rest},'sm') : ''}</div>
  <div class="fields"><label>Técnica<select data-ex="technique" data-k="${key}" data-i="${i}">${opts([['','Sin valorar'],['buena','Buena'],['regular','Regular'],['mala','Mala']], e.technique)}</select></label>
  <label>Esfuerzo<select data-ex="effort" data-k="${key}" data-i="${i}">${opts([['','Sin valorar'],['facil','Fácil'],['justo','Exigente, con margen'],['max','Al límite']], e.effort)}</select></label>
  <label>Descanso (s)<input type="number" min="0" max="900" data-ex="rest" data-k="${key}" data-i="${i}" value="${e.rest}"></label></div>
  <label class="check"><input type="checkbox" data-ex="discomfort" data-k="${key}" data-i="${i}" ${e.discomfort?'checked':''}>He notado molestias</label>
  <input data-ex="note" data-k="${key}" data-i="${i}" value="${esc(e.note)}" placeholder="Comentario (opcional)" maxlength="300" aria-label="Comentario"></section>`;
}
function editor(key) {
  const d = draftFor(key), live_ = key === 'a';
  const done = sum(d.exercises.map(e => e.sets.filter(s=>s.done).length)), total = sum(d.exercises.map(e => e.sets.length));
  return `<div class="head"><div><h1>${live_ ? 'Entrenamiento en curso' : 'Registrar entrenamiento'}</h1><p class="mut">${done} de ${total} series hechas</p></div>${live_ ? `<span class="clock acc" id="elapsed">${clock((Date.now()-d.start)/1000)}</span>` : ''}</div>
  <div class="fields"><label>Nombre<input data-w="name" data-k="${key}" value="${esc(d.name)}" maxlength="80"></label><label>Fecha<input type="date" data-w="date" data-k="${key}" value="${d.date}"></label>${live_ ? '' : `<label>Duración (min)<input type="number" min="0" max="600" data-w="duration" data-k="${key}" value="${d.duration ? Math.round(d.duration/60) : ''}"></label>`}</div>
  ${live_ ? `<div class="row"><span class="mut small">Descanso:</span>${[30,60,90,120].map(s => btn(s+' s','rest',{s},'sm')).join('')}${btn('Otro','rest-custom',{},'sm')}</div>` : ''}
  ${d.exercises.map((e,i) => exerciseBlock(e,i,key)).join('')}
  ${btn('Añadir ejercicio','pick',{k:key},'big')}
  <section class="card"><h2>Cómo ha ido</h2><div class="fields"><label>Energía<select data-w="energy" data-k="${key}">${opts([['','—'],[1,'1 · Muy baja'],[2,'2 · Baja'],[3,'3 · Normal'],[4,'4 · Buena'],[5,'5 · A tope']], d.energy)}</select></label><label>Fatiga o molestias<input data-w="fatigue" data-k="${key}" value="${esc(d.fatigue)}" maxlength="200"></label></div><label>Notas<textarea data-w="notes" data-k="${key}" maxlength="600">${esc(d.notes)}</textarea></label></section>
  ${btn(live_ ? 'Finalizar y guardar' : 'Guardar entrenamiento','finish',{k:key},'pri big')}
  ${btn('Descartar','discard',{k:key},'danger')}`;
}
Views.entrenar = () => {
  if (S.active) return editor('a');
  const today_ = plannedOn(today()), recent = live().filter(w => !w.sport).slice(-4).reverse();
  return `<div class="head"><h1>Entrenar</h1></div>
  <div class="grid">${S.plan.routines.map(r => card(esc(r.name), `<p class="mut small">${r.items.length} ejercicios${r.id === today_ ? ' · <span class="pill g">Toca hoy</span>' : ''}</p>${btn('Empezar','start',{r:r.id},'pri big')}`, r.id === today_ ? 'hero' : '')).join('')}
  ${card('Running o ciclismo', `<p class="mut small">Distancia, tiempo y ritmo.</p>${btn('Registrar actividad','cardio',{},'big')}`)}
  ${card('Sesión libre', `<p class="mut small">Añade los ejercicios sobre la marcha.</p>${btn('Empezar en blanco','start',{r:''},'big')}`)}</div>
  ${recent.length ? card('Repetir un entrenamiento', `<div class="list">${recent.map(w => `<div class="item"><div>${esc(w.name)}<div class="small mut">${fdate(w.date)}</div></div>${btn('Duplicar','dup',{id:w.id},'sm')}</div>`).join('')}</div>`) : ''}`;
};
Views.editar = () => S.edit ? editor('e') : Views.calendario();

function finish(key) {
  const d = draftFor(key);
  if (!d.date) return toast('Indica la fecha.');
  if (d.date > today()) return toast('No se puede guardar un entrenamiento con fecha futura.');
  if (!d.name.trim()) return toast('Ponle un nombre.');
  for (const e of d.exercises) for (const s of e.sets) if (s.done && (!(s.r >= 1) || !(s.w >= 0))) return toast(`Revisa peso y repeticiones de ${e.name}.`);
  const save = () => {
    const w = structuredClone(d);
    w.exercises = w.exercises.map(e => ({...e, sets:e.sets.filter(s => s.done)})).filter(e => e.sets.length);
    if (key === 'a') w.duration = Math.round((Date.now()-w.start)/1000);
    delete w.updated;
    const before = events().length;
    reward(() => Store.putWorkout(w));
    let changed = false;
    w.exercises.forEach(e => { if (S.recs.next[e.exId] && e.sets.some(s => s.w >= S.recs.next[e.exId] - .01)) { delete S.recs.next[e.exId]; changed = true; } });
    if (changed) Store.save('recs');
    if (key === 'a') { S.active = null; clearTimeout(Store.timers.active); Store.local('active', null); Store.save('active'); stopRest(); } else S.edit = null;
    const prs = events().filter(e => e.wid === w.id && e.type === 'pr').length;
    toast(prs && S.settings.nImprove ? `Guardado. ${prs} récord${prs>1?'s':''} personal${prs>1?'es':''}.` : 'Entrenamiento guardado.');
    nav('inicio');
  };
  if (!d.exercises.some(e => e.sets.some(s => s.done))) return confirmBox('Sin series marcadas', 'Se guardará solo la asistencia, sin ejercicios.', 'Guardar asistencia', save);
  const open = sum(d.exercises.map(e => e.sets.filter(s=>!s.done).length));
  open ? confirmBox('Quedan series sin marcar', `${open} series sin marcar no se guardarán.`, 'Guardar así', save) : save();
}

// Descanso: se calcula con la hora de fin para no desviarse en segundo plano
let restEnd = 0, restOver = false, audio = null, lock = null;
function wake() { try { navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {}); } catch (e) {} }
function startRest(sec) {
  if (!(sec > 0)) return;
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {}
  restEnd = Date.now() + sec*1000; restOver = false; paintRest();
}
function stopRest() { restEnd = 0; $('#rest').innerHTML = ''; }
function beep() {
  if (S.settings.sound && audio) [0,.25,.5].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .25; o.connect(g).connect(audio.destination); o.start(audio.currentTime+t); o.stop(audio.currentTime+t+.15); });
  if (S.settings.vibrate) navigator.vibrate?.([200,100,200]);
}
function paintRest() {
  if (!restEnd) return;
  const left = Math.ceil((restEnd - Date.now())/1000);
  if (left <= 0 && !restOver) { restOver = true; beep(); }
  $('#rest').innerHTML = `<div class="dock ${restOver?'over':''}"><div><div class="small">${restOver?'Descanso terminado':'Descanso'}</div><div class="clock">${clock(left)}</div></div><div class="row">${restOver?'':btn('+15 s','rest-add',{},'sm')}${btn(restOver?'Listo':'Detener','rest-stop',{},'sm')}</div></div>`;
}
let lastPaint = '';
setInterval(() => {
  const el = $('#elapsed'); if (el && S.active) el.textContent = clock((Date.now()-S.active.start)/1000);
  if (!restEnd) return;
  const key = String(Math.ceil((restEnd-Date.now())/1000));
  if (key !== lastPaint && !(restOver)) { lastPaint = key; paintRest(); }
}, 250);
