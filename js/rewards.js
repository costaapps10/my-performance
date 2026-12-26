'use strict';
// PUNTOS, INSIGNIAS y RANKING. Nada de esto se guarda aparte: se calcula a partir de tus sesiones,
// así no puede haber puntos ni insignias duplicados.
const PTS = {gym:10, complete:20, activity:20, minSets:3, minKm:1};

// REGLA ÚNICA DE PUNTOS. La función points_between de supabase/migrations/002_puntos_ranking.sql es su
// copia exacta: si cambias algo aquí, cambia también el SQL.
//  · Gimnasio (sesión sin deporte): 10 por día. 20 más si una sesión del día tiene 3 series o más
//    con done = true y repeticiones >= 1. Una asistencia sin series también es un día de gimnasio.
//  · Cardio (sport = running o cycling) de 1 km o más: 20 por día.
//  · No cuentan la papelera, las fechas futuras ni otros deportes. "Hoy" es el día de España.
const spainToday = (now = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Madrid', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
// Solo valores numéricos corrientes (8, "8", 5.25), igual que la expresión regular del SQL
const numValue = v => /^[0-9]+(\.[0-9]+)?$/.test(String(v)) ? Number(v) : 0;
const doneSets = w => (w.exercises || []).flatMap(e => e.sets || []).filter(s => String(s.done) === 'true' && numValue(s.r) >= 1).length;
function pointsFor(from = '0000-00-00', to = spainToday()) {
  const gym = new Map(), act = new Set(), now = spainToday();
  for (const w of S.workouts) {
    if (String(w.deleted) === 'true' || w.date < from || w.date > to || w.date > now) continue;
    const sport = w.sport ?? '';
    if (sport === '') gym.set(w.date, gym.get(w.date) || doneSets(w) >= PTS.minSets);
    else if ((sport === 'running' || sport === 'cycling') && numValue(w.km) >= PTS.minKm) act.add(w.date);
  }
  const done = [...gym.values()].filter(Boolean).length;
  return {points:gym.size*PTS.gym + done*PTS.complete + act.size*PTS.activity, gym_days:gym.size, workout_days:done, activity_days:act.size};
}
// Semana (desde el lunes) y mes en curso: los mismos límites que usa el ranking
const weekPoints = () => pointsFor(monday(spainToday())).points;
const monthPoints = () => pointsFor(spainToday().slice(0,8)+'01').points;

// Semanas seguidas cumpliendo el objetivo: la mejor racha de todo el historial
function streaks() {
  const days = new Set(live().filter(w => w.date <= today()).map(w => w.date));
  const weeks = [...new Set([...days].map(monday))].sort();
  let run = 0, best = 0, prev = null; const reached = {};
  for (const w of weeks) {
    const n = [...days].filter(d => monday(d) === w).length;
    if (n >= S.settings.weeklyGoal) { run = prev && daysBetween(prev, w) === 7 ? run + 1 : 1; prev = w; if (run > best) { best = run; reached[run] = w; } }
  }
  return {best, reached};
}

// Insignias: {id, cat, title, desc, got, date, have, need}
function badges() {
  const list = live().filter(w => w.date <= today()), out = [];
  const add = (id, cat, title, desc, have, need, date) => out.push({id, cat, title, desc, have:Math.min(have, need), need, got:have >= need, date:have >= need ? date : null});
  const days = [...new Set(list.map(w => w.date))].sort();
  [['a1','Primer paso',1],['a10','Constante',10],['a50','Imparable',50],['a100','Centurión',100]].forEach(([id,t,n]) =>
    add(id, 'Constancia', t, n === 1 ? 'Tu primer día de entrenamiento' : `${n} días de entrenamiento`, days.length, n, days[n-1]));
  const st = streaks();
  [['s4','Mes firme',4],['s12','Trimestre de hierro',12]].forEach(([id,t,n]) => add(id, 'Constancia', t, `${n} semanas seguidas cumpliendo tu objetivo`, st.best, n, st.reached[n]));

  const prs = events(list).filter(e => e.type === 'pr');
  add('p1', 'Fuerza', 'Primer récord', 'Supera una marca personal', prs.length, 1, prs[0]?.date);
  add('p10', 'Fuerza', 'Rompemarcas', '10 récords personales', prs.length, 10, prs[9]?.date);
  // Mayor subida de peso en un mismo ejercicio desde la primera vez
  const gains = usedIds(list).map(id => { const h = exHistory(id, list).filter(x => x.top > 0); return h; }).filter(h => h.length);
  [['k10','Más fuerte',10],['k25','Otra liga',25]].forEach(([id,t,n]) => {
    const hits = gains.map(h => h.find(x => x.top - h[0].top >= n)).filter(Boolean).map(x => x.date).sort();
    add(id, 'Fuerza', t, `Sube ${fw(n)} en un ejercicio`, Math.max(0, ...gains.map(h => Math.max(...h.map(x => x.top)) - h[0].top)), n, hits[0]);
  });

  const rs = list.filter(w => w.sport === 'running');
  const longest = Math.max(0, ...rs.map(w => w.km));
  [['r1','En marcha','Tu primera carrera',0.01],['r5','5K','Corre 5 km de una vez',5],['r10','10K','Corre 10 km de una vez',10],['r21','Media maratón','Corre 21,1 km de una vez',21.097]].forEach(([id,t,d,n]) =>
    add(id, 'Running', t, d, longest, n, rs.find(w => w.km >= n)?.date));
  let acc = 0, at100;
  rs.forEach(w => { acc += w.km; if (!at100 && acc >= 100) at100 = w.date; });
  add('r100', 'Running', '100 km', '100 km acumulados', acc, 100, at100);
  const goals = S.goals.list.filter(g => g.type.startsWith('run_'));
  add('rg', 'Running', 'Objetivo cumplido', 'Completa un objetivo de running', goals.filter(g => goalProgress(g).pct >= 100).length, 1, null);
  return out;
}
const earned = () => badges().filter(b => b.got);

// Ejecuta un guardado y avisa de los puntos e insignias que ha aportado
function reward(save) {
  const before = {p:pointsFor().points, b:new Set(earned().map(b => b.id))};
  save();
  const gained = pointsFor().points - before.p, fresh = earned().filter(b => !before.b.has(b.id));
  if (gained > 0) toast(`+${gained} puntos`);
  if (fresh.length) toast(fresh.length === 1 ? `Nueva insignia: ${fresh[0].title}` : `${fresh.length} insignias nuevas`);
}

const BADGE_ICONS = {Constancia:'M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', Fuerza:'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12', Running:'M13 4a2 2 0 100 .1M4 17l5-1 2-4M11 12l3 3v6M9 9l4-2 3 4h3'};
const medal = b => `<div class="medal ${b.got ? 'got' : ''}" title="${esc(b.desc)}"><span class="disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${BADGE_ICONS[b.cat]}"/></svg></span><b>${esc(b.title)}</b><small>${esc(b.desc)}</small><em>${b.got ? (b.date ? fdate(b.date,{day:'numeric',month:'short',year:'2-digit'}) : 'Conseguida') : `${num(Math.floor(b.have*10)/10)} de ${num(b.need)}`}</em></div>`;

function pointsCard() {
  const total = pointsFor().points, week = weekPoints(), month = monthPoints();
  return `<section class="card hero"><div class="row">${avatar()}<div style="min-width:0;flex:1"><p class="small mut">Puntos totales</p><div class="score">${total.toLocaleString('es-ES')}</div></div></div>
    <div class="duo"><div><b>${week}</b><span>esta semana</span></div><div><b>${month}</b><span>este mes</span></div></div>
    <p class="small mut">Por día: ${PTS.gym} por ir al gimnasio, ${PTS.complete} por completar un entrenamiento (${PTS.minSets} series o más) y ${PTS.activity} por correr o pedalear ${PTS.minKm} km o más.</p>
    ${Cloud.cfg ? btn('Ver ranking de amigos','rank-open',{},'sm') : ''}</section>`;
}
function badgesCard() {
  const all = badges(), n = all.filter(b => b.got).length;
  return card(`Insignias · ${n} de ${all.length}`, ['Constancia','Fuerza','Running'].map(c => `<h3>${c}</h3><div class="medals">${all.filter(b => b.cat === c).map(medal).join('')}</div>`).join(''));
}

// Tarjeta de Inicio: puntos, últimas insignias (o la siguiente) y acceso al ranking
function homeRewards() {
  const all = badges(), got = all.filter(b => b.got), latest = [...got].sort((a,b) => (b.date || '').localeCompare(a.date || '')).slice(0,3);
  const next = all.filter(b => !b.got).sort((a,b) => b.have/b.need - a.have/a.need)[0];
  const disc = b => `<span class="disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${BADGE_ICONS[b.cat]}"/></svg></span>`;
  const body = latest.length ? `<div class="hr-badges">${latest.map(b => `<div class="hr-badge got">${disc(b)}<b>${esc(b.title)}</b></div>`).join('')}</div>`
    : `<div class="hr-next">${disc(next)}<div><small>Siguiente insignia</small><b>${esc(next.title)}</b><span>${esc(next.desc)} · ${num(Math.floor(next.have*10)/10)} de ${num(next.need)}</span>${progressBar(Math.round(next.have/next.need*100))}</div></div>`;
  return `<section class="card home-rewards" aria-label="Puntos e insignias">
    <div class="hr-top"><div><b class="acc">${weekPoints().toLocaleString('es-ES')}</b><span>puntos esta semana</span></div><div><b>${pointsFor().points.toLocaleString('es-ES')}</b><span>puntos totales</span></div></div>
    <div class="hr-actions">${Cloud.cfg ? btn('Ver ranking','rank-open',{},'pri') : ''}${btn(`Insignias ${got.length}/${all.length}`,'go',{to:'ajustes'})}</div>
    ${body}</section>`;
}

// ===== Ranking entre amigos =====
const Rank = {period:'week', rows:{}, error:'', missing:false, loading:false, version:0};
const rankReset = () => Object.assign(Rank, {rows:{}, error:'', missing:false, version:Rank.version + 1});
// Al guardar o borrar una sesión, el ranking cargado deja de valer
function rankStale() { Rank.rows = {}; Rank.version++; }
const unsynced = () => Object.keys(Cloud.ls('mp:outbox') || {}).some(k => k.startsWith('u/lists/workouts/'));
async function rankLoad() {
  if (Rank.loading) return;
  Rank.loading = true; Rank.error = '';
  const period = Rank.period, version = Rank.version;
  try {
    await Promise.all(Object.values(Store.chains)); // primero se guardan y suben las sesiones pendientes
    await Cloud.flush();
    const rows = await Cloud.rpc('ranking', {p_period:period});
    if (version === Rank.version) Rank.rows[period] = rows; // si algo cambió mientras tanto, se vuelve a pedir
  } catch (e) {
    console.warn(e);
    Rank.missing = e.code === 'PGRST202' || e.code === '42883' || e.status === 404;
    Rank.error = e.message;
  }
  Rank.loading = false; render();
}
// Mismos puntos, misma posición
const withPosition = rows => rows.map(r => ({...r, pos:1 + rows.filter(x => x.points > r.points).length}));
function rankView() {
  if (Rank.missing) return card('Ranking pendiente de activar', `<p class="mut">Falta ejecutar en Supabase el archivo <b>002_puntos_ranking.sql</b>. El resto de la app funciona con normalidad.</p>${btn('Comprobar de nuevo','rank-reload',{},'sm')}`);
  if (Rank.error) return card('No se pudo cargar el ranking', `<p class="mut">${esc(Rank.error)}</p>${btn('Reintentar','rank-reload',{},'pri')}`);
  const rows = Rank.rows[Rank.period];
  const tabs = `<div class="seg">${btn('Semanal','rank-period',{v:'week'},Rank.period === 'week' ? 'on' : '')}${btn('Mensual','rank-period',{v:'month'},Rank.period === 'month' ? 'on' : '')}</div>`;
  if (!rows) { if (!Rank.loading) rankLoad(); return tabs + '<p class="mut">Calculando…</p>'; }
  const me = rows.find(r => r.is_me), others = rows.length - 1;
  // Inicio usa lo que hay en este dispositivo y el ranking lo que hay en la nube: si difieren, se dice
  const here = Rank.period === 'week' ? weekPoints() : monthPoints();
  const notice = unsynced() ? card('Hay sesiones sin subir', `<p class="mut small">El ranking las sumará cuando se sincronicen.</p>${btn('Reintentar','rank-reload',{},'sm')}`)
    : me && Number(me.points) !== here ? card('Datos sin actualizar', `<p class="mut small">Este dispositivo calcula ${here} puntos y la nube ${Number(me.points)}. Actualiza para verlos iguales.</p>${btn('Actualizar datos','rank-refresh',{},'sm')}`) : '';
  return `${tabs}${notice}${me && !me.visible ? card('Tus amigos no ven tus puntos', `<p class="mut small">Si participas, tus amigos verán tu usuario y los totales de la semana y del mes. Nunca tus sesiones, pesos ni recorridos.</p>${btn('Participar en el ranking','rank-join',{v:'1'},'pri')}`, 'hero') : ''}
    <section class="card"><ol class="rank">${withPosition(rows).map(r => `<li class="${r.is_me ? 'me' : ''} ${r.pos <= 3 && r.points ? 'top'+r.pos : ''}"><span class="pos">${r.pos}</span><span class="who"><b>${r.is_me ? 'Tú' : '@'+esc(r.username)}</b><small>Gimnasio ${Number(r.gym_days)} · Cardio ${Number(r.activity_days)}</small></span><span class="val">${Number(r.points)}<small>pts</small></span>${r.is_me ? '<span></span>' : btn('Comparar','rank-vs',{id:r.id},'sm')}</li>`).join('')}</ol>
    ${others ? '' : empty('Aún no hay amigos en el ranking. Añádelos en la pestaña Amigos y pídeles que participen.')}</section>
    ${me?.visible ? `<p class="small mut">Apareces en el ranking de tus amigos. ${btn('Dejar de participar','rank-join',{v:''},'x')}</p>` : ''}`;
}
function compare(id) {
  const rows = Rank.rows[Rank.period] || [], me = rows.find(r => r.is_me), o = rows.find(r => r.id === id); if (!me || !o) return;
  modal(`Tú y @${o.username}`, `<p class="small mut">${Rank.period === 'week' ? 'Esta semana' : 'Este mes'}</p>${[['Puntos','points'],['Días de gimnasio','gym_days'],['Entrenamientos completos','workout_days'],['Días de cardio','activity_days']].map(([l,k]) => { const a = Number(me[k]), b = Number(o[k]), m = Math.max(a, b, 1);
    return `<div class="vs"><span class="small mut">${l}</span><div><b>${a}</b><i style="width:${a/m*100}%"></i><small>Tú</small></div><div class="other"><b>${b}</b><i style="width:${b/m*100}%"></i><small>@${esc(o.username)}</small></div></div>`; }).join('')}`);
}
const REWARD_ACTIONS = {
  'rank-open':() => { Social.tab = 'ranking'; rankReset(); nav('community'); },
  'rank-period':d => { Rank.period = d.v; render(); },
  'rank-reload':() => { rankReset(); render(); },
  'rank-refresh':async () => { await Promise.all(Object.values(Store.chains)); await Store.load(); rankReset(); render(); toast('Datos actualizados.'); },
  'rank-vs':d => compare(d.id),
  'rank-join':async d => {
    try { await Cloud.api(`profiles?id=eq.${Cloud.session.uid}`, {method:'PATCH', body:{ranking:!!d.v}, headers:{Prefer:'return=minimal'}}); rankReset(); render(); toast(d.v ? 'Ya apareces en el ranking de tus amigos.' : 'Has dejado el ranking.'); }
    catch (e) { toast('No se pudo cambiar: ' + e.message); }
  }
};
