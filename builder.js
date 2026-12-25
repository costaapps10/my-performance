'use strict';
// Ejercicios escritos a mano y días formados por grupos musculares.
// target: {k:'a'|'e'} = entrenamiento abierto · {r:id} = rutina · {} = solo biblioteca
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const routineMuscles = r => r.muscles?.length ? r.muscles : [...new Set(r.items.map(i => exById(i.exId).muscle))].filter(Boolean);

function addExerciseTo(target, exId) {
  const ex = exById(exId);
  if (target.r) {
    const r = routineById(target.r); if (!r) return;
    r.items.push({exId, sets:ex.sets || 3, reps:ex.reps || 12, rest:ex.rest ?? S.settings.defaultRest, weight:ex.weight ?? null});
    Store.save('plan'); toast(`${ex.name} añadido a ${r.name}.`);
  } else if (target.k) {
    const l = draftFor(target.k).exercises, i = target.swap;
    if (i != null && l[i]) { if (l[i].sets.some(s => s.done)) l.splice(i+1, 0, newEntry(exId)); else l[i] = newEntry(exId); } else l.push(newEntry(exId));
    touched(target.k);
  }
}

function pickExercise(target) {
  const r = target.r ? routineById(target.r) : routineById(draftFor(target.k)?.routineId);
  const muscles = r ? routineMuscles(r) : [];
  modal('Añadir ejercicio', `<label>Nombre del ejercicio<input id="pq" maxlength="80" autocomplete="off" placeholder="Escribe cualquier nombre"></label><button type="button" class="pri big" id="pnew"></button><p class="small mut">O toca uno de tu biblioteca:</p><div class="list" id="plist"></div>`);
  const q = $('#pq');
  const list = () => {
    const s = norm(q.value), rank = e => (S.library.favs.includes(e.id) ? 2 : 0) + (muscles.includes(e.muscle) ? 1 : 0) + (e.id[0] === 'c' ? .5 : 0);
    const found = visibleExercises().filter(e => norm(`${e.name} ${e.muscle} ${e.machine}`).includes(s)).sort((a,b) => rank(b) - rank(a));
    $('#pnew').textContent = q.value.trim() ? `Crear «${q.value.trim()}»` : 'Crear ejercicio nuevo';
    $('#plist').innerHTML = found.map(e => `<div class="item"><div>${esc(e.name)}<div class="small mut">${esc(e.muscle)}${e.machine ? ' · '+esc(e.machine) : ''}</div></div><button type="button" class="sm" data-pick="${esc(e.id)}">Añadir</button></div>`).join('') || empty('No está en tu biblioteca. Créalo con el botón verde.');
  };
  q.oninput = list;
  q.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('#pnew').click(); } };
  $('#pnew').onclick = () => exerciseForm(null, target, q.value.trim());
  $('#plist').onclick = ev => { const b = ev.target.closest('[data-pick]'); if (!b) return; addExerciseTo(target, b.dataset.pick); closeModal(); render(); };
  list();
}

function exerciseForm(id, target = {}, name = '') {
  const r = target.r ? routineById(target.r) : null, u = S.settings.unit;
  const e = id ? exById(id) : {name, muscle:(r && routineMuscles(r)[0]) || 'Pecho', machine:'', step:2.5, desc:'', weight:null, sets:3, reps:12, rest:S.settings.defaultRest};
  const n = (name, label, value, min, max, required) => ({name, label, type:'number', min, max, required, value:value ?? ''});
  formModal(id ? 'Editar ejercicio' : 'Nuevo ejercicio', [
    {name:'name', label:'Nombre', required:true, value:e.name},
    {name:'muscle', label:'Grupo muscular', type:'select', options:MUSCLES.map(m => [m,m]), value:e.muscle},
    {name:'machine', label:'Máquina o material (opcional)', value:e.machine},
    n('weight', `Peso (${u})`, e.weight == null ? null : toU(e.weight), 0, 2000),
    {...n('sets', 'Series', e.sets ?? 3, 1, 12, true), step:1},
    {...n('reps', 'Repeticiones', e.reps ?? 12, 1, 200, true), step:1},
    {...n('rest', 'Descanso (segundos)', e.rest ?? S.settings.defaultRest, 0, 900, true), step:1},
    n('step', `Cuánto sube el peso cada vez (${u})`, toU(e.step ?? 2.5), 0, 50, true),
    {name:'desc', label:'Notas', type:'textarea', value:e.desc}], v => {
    if (!(v.sets >= 1 && v.sets <= 12) || !(v.reps >= 1) || v.rest < 0 || v.weight < 0) { toast('Revisa series, repeticiones, descanso y peso.'); return false; }
    if (visibleExercises().some(x => x.id !== id && norm(x.name) === norm(v.name))) { toast('Ya tienes un ejercicio con ese nombre.'); return false; }
    Object.assign(v, {sets:Math.round(v.sets), reps:Math.round(v.reps), weight:v.weight == null ? null : fromU(v.weight), step:fromU(v.step)});
    if (!id) { const x = {id:'c'+uid(), ...v}; S.library.custom.push(x); Store.save('library'); addExerciseTo(target, x.id); if (!target.r && !target.k) toast('Ejercicio guardado en tu biblioteca.'); return; }
    if (S.library.custom.some(x => x.id === id)) Object.assign(S.library.custom.find(x => x.id === id), v); else S.library.edits[id] = v;
    Store.save('library'); toast('Ejercicio actualizado.');
  });
}
function duplicateExercise(id) {
  const e = exById(id); let name = e.name + ' (copia)';
  while (visibleExercises().some(x => norm(x.name) === norm(name))) name += ' 2';
  S.library.custom.push({...e, id:'c'+uid(), name}); Store.save('library'); render(); toast('Copia creada. Puedes editarla.');
}

function routineItemForm(rid, i) {
  const r = routineById(rid), it = r.items[i], u = S.settings.unit;
  formModal(exById(it.exId).name, [
    {name:'weight', label:`Peso de partida (${u})`, type:'number', min:0, max:2000, value:it.weight == null ? '' : toU(it.weight)},
    {name:'sets', label:'Series', type:'number', step:1, min:1, max:12, required:true, value:it.sets},
    {name:'reps', label:'Repeticiones', type:'number', step:1, min:1, max:200, required:true, value:it.reps},
    {name:'rest', label:'Descanso (s)', type:'number', step:1, min:0, max:900, required:true, value:it.rest},
    {name:'remove', label:'Quitar de la rutina', type:'check'}], v => {
    if (v.remove) r.items.splice(i, 1);
    else r.items[i] = {exId:it.exId, sets:v.sets, reps:v.reps, rest:v.rest, weight:v.weight == null ? null : fromU(v.weight)};
    Store.save('plan');
  });
}

// Elegir los músculos de un día: reutiliza la rutina con esa combinación o crea una vacía
function dayMusclesForm(i) {
  const current = routineById(S.plan.week[i]), on = current ? routineMuscles(current) : [];
  formModal(`${DAYS[i]}: ¿qué entrenas?`, MUSCLES.map((m,k) => ({name:'m'+k, label:m, type:'check', value:on.includes(m)})), v => {
    const muscles = MUSCLES.filter((_,k) => v['m'+k]);
    if (!muscles.length) { S.plan.week[i] = 'rest'; Store.save('plan'); toast(`${DAYS[i]}: descanso.`); return; }
    const key = list => [...list].sort().join();
    let r = S.plan.routines.find(x => key(routineMuscles(x)) === key(muscles));
    if (!r) { r = {id:'r'+uid(), name:muscles.join(' + '), muscles, items:[]}; S.plan.routines.push(r); }
    S.plan.week[i] = r.id; Store.save('plan');
    toast(`${DAYS[i]}: ${r.name}.`);
    if (!r.items.length) setTimeout(() => pickExercise({r:r.id}), 0);
  }, 'Guardar día');
}
