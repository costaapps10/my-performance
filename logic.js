'use strict';
// Cálculos: historial, récords, progresión, estancamiento, informes, objetivos
const live = () => S.workouts.filter(w => !w.deleted);
const allExercises = () => [...LIBRARY.map(e => ({...e, ...S.library.edits[e.id]})), ...S.library.custom];
const exById = id => allExercises().find(e => e.id === id) || {id, name:'Ejercicio eliminado', muscle:'', machine:'', step:2.5, desc:''};
const visibleExercises = () => allExercises().filter(e => !S.library.hidden.includes(e.id));
const routineById = id => S.plan.routines.find(r => r.id === id);

// Pesos guardados siempre en kg
const LB = 2.2046226;
const toU = kg => Math.round((S.settings.unit === 'lb' ? kg*LB : kg) * 4) / 4;
const fromU = v => S.settings.unit === 'lb' ? Math.round(v/LB*1000)/1000 : v;
const num = v => v.toLocaleString('es-ES', {maximumFractionDigits:2});
const fw = kg => `${num(toU(kg))} ${S.settings.unit}`;
const fvol = kg => `${Math.round(S.settings.unit === 'lb' ? kg*LB : kg).toLocaleString('es-ES')} ${S.settings.unit}`;
function stepKg(ex) {
  const s = ex.step || 0;
  if (S.settings.unit !== 'lb' || !s) return s;
  return fromU(Math.max(2.5, Math.round(s*LB/2.5)*2.5));
}

const e1rm = (w, r) => w > 0 ? w * (1 + Math.min(r, 20)/30) : r;
const setsOf = e => (e.sets || []).filter(s => s.done && s.r > 0);
const volume = w => sum(w.exercises.flatMap(e => setsOf(e).map(s => s.w * s.r)));

function exHistory(exId, list = live()) {
  return list.flatMap(w => w.exercises.filter(e => e.exId === exId && setsOf(e).length).map(e => {
    const sets = setsOf(e), top = Math.max(...sets.map(s => s.w)), atTop = sets.filter(s => s.w === top);
    return {wid:w.id, date:w.date, e, sets, top, atTop, reps:sets.map(s => s.r), vol:sum(sets.map(s => s.w*s.r)),
      score:Math.max(...sets.map(s => e1rm(s.w, s.r))), maxReps:Math.max(...atTop.map(s => s.r))};
  }));
}
const usedIds = list => [...new Set((list || live()).flatMap(w => w.exercises.filter(e => setsOf(e).length).map(e => e.exId)))];

function records(exId) {
  const h = exHistory(exId); if (!h.length) return null;
  const best = f => h.reduce((a,b) => f(b) > f(a) ? b : a);
  return {weight:best(x => x.top), e1:best(x => x.score), vol:best(x => x.vol)};
}
// Recorre el historial y marca subidas, récords y mejoras
function events(list = live()) {
  const out = [], seen = {};
  for (const w of list) for (const e of w.exercises) {
    const h = exHistory(e.exId, [{...w, exercises:[e]}])[0]; if (!h) continue;
    const p = seen[e.exId];
    if (p) {
      const base = {date:w.date, exId:e.exId, wid:w.id};
      if (h.top > p.last.top) out.push({...base, type:'up', from:p.last.top, to:h.top});
      if (h.top > p.maxW) out.push({...base, type:'pr', what:'peso', value:h.top});
      else if (h.score > p.best + 1e-6) out.push({...base, type:'pr', what:'rendimiento', value:h.score});
      if (h.score > p.last.score + 1e-6) out.push({...base, type:'better'});
      p.maxW = Math.max(p.maxW, h.top); p.best = Math.max(p.best, h.score); p.last = h;
    } else seen[e.exId] = {maxW:h.top, best:h.score, last:h};
  }
  return out;
}

function stall(exId) {
  const h = exHistory(exId), K = S.settings.stallSessions;
  let best = -1, at = 0;
  h.forEach((x,i) => { if (x.score > best + 1e-6) { best = x.score; at = i; } });
  const flat = h.length - 1 - at;
  if (flat < K - 1) return null;
  const last = h.slice(-3), ex = exById(exId), l = last[last.length-1], tips = [];
  const target = l.e.targetReps || 12;
  if (last.some(x => x.e.technique === 'mala')) tips.push('La técnica salió mal en alguna sesión reciente: baja la carga un 10 % y consolida el movimiento.');
  if (last.some(x => x.e.discomfort)) tips.push('Anotaste molestias. No subas la carga y, si persisten, consulta con un profesional.');
  if (l.reps.some(r => r < target*0.7)) tips.push(`Quedas lejos de las ${target} repeticiones: prueba ${fw(l.top*0.9)} y completa todas las series antes de volver a subir.`);
  else tips.push('Intenta sumar una repetición en la primera serie antes de cambiar el peso.');
  if ((l.e.rest || 0) < 120) tips.push(`Descansas ${l.e.rest || S.settings.defaultRest} s: prueba con ${(l.e.rest || S.settings.defaultRest)+30} s entre series.`);
  if (last.every(x => x.e.effort === 'max')) tips.push('Las últimas sesiones fueron al límite: una semana con menos carga puede ayudarte.');
  const alts = visibleExercises().filter(e => e.muscle === ex.muscle && e.id !== exId).slice(0,3).map(e => e.name);
  return {exId, since:h[at].date, sessions:flat, last, tips, alts, weeks:Math.floor(daysBetween(h[at].date, today())/7)};
}

// Recomendación de subida: exige repeticiones, técnica, sensaciones y ausencia de molestias
function progression(exId) {
  const h = exHistory(exId); if (!h.length) return null;
  const N = S.settings.reviewEvery, l = h[h.length-1], ex = exById(exId), recent = h.slice(-N);
  const sets = l.e.targetSets || 3, reps = l.e.targetReps || 12, why = [];
  if (recent.length < N) why.push(`Faltan sesiones: ${recent.length} de ${N}.`);
  if (recent.some(x => x.top !== l.top)) why.push('El peso ha cambiado hace poco: consolídalo.');
  if (recent.some(x => x.atTop.filter(s => s.r >= (x.e.targetReps || reps)).length < (x.e.targetSets || sets))) why.push(`Aún no completas ${sets} × ${reps} en cada sesión.`);
  if (recent.some(x => x.e.technique !== 'buena')) why.push('Marca la técnica como «Buena» en las series completadas.');
  if (recent.some(x => !x.e.effort || x.e.effort === 'max')) why.push('El esfuerzo fue al límite o no está anotado.');
  if (recent.some(x => x.e.discomfort)) why.push('Hay molestias anotadas.');
  const step = stepKg(ex), ready = !why.length && l.top > 0 && step > 0;
  if (!why.length && !ready) why.push('Sin peso añadido: intenta sumar repeticiones o segundos.');
  return {exId, ready, why, from:l.top, to:l.top + step, big:ready && step/l.top > 0.1, key:l.wid, reps, sets};
}
function pendingRecs() {
  return usedIds().map(progression).filter(p => p && p.ready && !S.recs.log.some(r => r.exId === p.exId && r.key === p.key));
}

function trainedDays(from, to, list = live()) { return new Set(list.filter(w => w.date >= from && w.date <= to).map(w => w.date)); }
function weekStreak() {
  const list = live(); let wk = monday(today()), n = 0;
  if (trainedDays(wk, addDays(wk,6), list).size >= S.settings.weeklyGoal) n++;
  for (wk = addDays(wk,-7); trainedDays(wk, addDays(wk,6), list).size >= S.settings.weeklyGoal; wk = addDays(wk,-7)) n++;
  return n;
}
function plannedOn(date) {
  const o = S.plan.overrides[date];
  return o !== undefined ? o : S.plan.week[(day(date).getDay()+6)%7];
}
function nextPlanned() {
  const list = live();
  for (let i=0; i<60; i++) {
    const d = addDays(today(), i), r = routineById(plannedOn(d));
    if (r && !list.some(w => w.date === d)) return {date:d, routine:r};
  }
  return null;
}
function periodStats(from, to) {
  const list = live().filter(w => w.date >= from && w.date <= to);
  const muscles = {};
  list.forEach(w => w.exercises.forEach(e => { const n = setsOf(e).length; if (n) { const m = exById(e.exId).muscle || e.muscle; muscles[m] = (muscles[m]||0)+n; } }));
  const ev = events().filter(e => e.date >= from && e.date <= to);
  return {list, muscles, ev, days:new Set(list.map(w => w.date)).size, sessions:list.length,
    exercises:sum(list.map(w => w.exercises.filter(e => setsOf(e).length).length)),
    time:sum(list.map(w => w.duration||0)), vol:sum(list.map(volume))};
}

const GOAL_TYPES = {days:'Días por semana', weight:'Peso en un ejercicio', reps:'Repeticiones en un ejercicio', prs:'Récords este mes', consistency:'Constancia (4 semanas)', muscles:'Todos los músculos esta semana', run_dist:'Correr una distancia (km)', run_month:'Kilómetros al mes', run_pace:'Ritmo objetivo (min/km, 5,5 = 5:30)', run_best:'Batir mi marca en una distancia (km)'};
function goalProgress(g) {
  const wk = monday(today()), month = today().slice(0,8)+'01';
  const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
  if (g.type === 'run_dist') { const v = Math.max(0, ...runs().map(w => w.km)); return {pct:clamp(Math.floor(v/g.target*100)), label:`Correr ${num(g.target)} km`, now:`más larga: ${kmTxt(v)}`}; }
  if (g.type === 'run_month') { const v = periodKm(month, today()).km; return {pct:clamp(Math.floor(v/g.target*100)), label:`Correr ${num(g.target)} km este mes`, now:kmTxt(v)}; }
  if (g.type === 'run_pace') { const l = runs().filter(w => w.km >= 1), v = l.length ? Math.min(...l.map(w => w.duration/w.km)) : 0; return {pct:v ? clamp(Math.floor(g.target*60/v*100)) : 0, label:`Ritmo de ${paceTxt(g.target*60)}`, now:v ? `mejor: ${paceTxt(v)}` : 'sin carreras de 1 km o más'}; }
  if (g.type === 'run_best') { const old = bestFor(g.target, runs().filter(w => w.date < g.since)), now = bestFor(g.target, runs().filter(w => w.date >= g.since)); return {pct:now ? (!old || now.t < old.t ? 100 : clamp(Math.floor(old.t/now.t*100))) : 0, label:`Nueva mejor marca en ${num(g.target)} km`, now:now ? `desde el objetivo: ${clock(now.t)}` : 'aún sin intento'}; }
  if (g.type === 'days') { const n = trainedDays(wk, addDays(wk,6)).size; return {pct:clamp(n/g.target*100), label:`Ir ${g.target} días por semana`, now:`${n} de ${g.target}`}; }
  if (g.type === 'weight') { const r = records(g.exId), v = r ? r.weight.top : 0; return {pct:clamp(v/g.target*100), label:`${exById(g.exId).name}: llegar a ${fw(g.target)}`, now:r ? `mejor: ${fw(v)}` : 'sin registros'}; }
  if (g.type === 'reps') { const v = Math.max(0, ...history(g.exId).flatMap(h => h.sets.map(s => s.r))); return {pct:clamp(v/g.target*100), label:`${exById(g.exId).name}: ${g.target} repeticiones`, now:`mejor serie: ${v}`}; }
  if (g.type === 'prs') { const n = events().filter(e => e.type === 'pr' && e.date >= month).length; return {pct:clamp(n/g.target*100), label:`${g.target} récords este mes`, now:`${n} de ${g.target}`}; }
  if (g.type === 'consistency') { let ok = 0; for (let i=0;i<4;i++) { const s = addDays(wk,-7*i); if (trainedDays(s, addDays(s,6)).size >= S.settings.weeklyGoal) ok++; } return {pct:ok*25, label:'Constancia durante un mes', now:`${ok} de 4 semanas cumplidas`}; }
  const main_ = MUSCLES.filter(x => x !== 'Glúteos'), m = Object.keys(periodStats(wk, addDays(wk,6)).muscles).filter(x => main_.includes(x)).length;
  return {pct:clamp(m/main_.length*100), label:'Trabajar todos los grupos musculares', now:`${m} de ${main_.length} esta semana`};
}
function notices() {
  const out = [], s = S.settings;
  if (s.nImprove) { const since = addDays(today(), -7); events().filter(e => e.type === 'up' && e.date >= since).slice(-3).forEach(e => out.push({cls:'g', tag:'Mejora', text:`${exById(e.exId).name}: de ${fw(e.from)} a ${fw(e.to)}`, go:'progreso'})); }
  if (s.nStall) usedIds().map(stall).filter(Boolean).slice(0,3).forEach(x => out.push({cls:'w', tag:'Estancado', text:`${exById(x.exId).name}, sin mejorar desde el ${fdate(x.since)}`, go:'progreso'}));
  if (s.nWeekly && live().length) { const wk = monday(today()), p = periodStats(addDays(wk,-7), addDays(wk,-1)); if (p.sessions) out.push({cls:'b', tag:'Semanal', text:`La semana pasada: ${p.days} días y ${fvol(p.vol)} de volumen`, go:'informes'}); }
  return out;
}
