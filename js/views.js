'use strict';
// Pantallas
const UI = {month:today().slice(0,7), ex:null, report:'week', act:'week', offset:0, q:'', muscle:'', fav:false, cmpA:'', cmpB:'', range:0};
const dayStatus = (d, list) => {
  const done = list.filter(w => w.date === d), p = plannedOn(d), r = routineById(p);
  return {done, r, p, cls:(done.length ? 'done' : r && d >= today() ? 'plan' : '') + (d === today() ? ' today' : ''),
    label:done.length ? done[0].name : r ? r.name : p === 'optional' ? 'Opcional' : 'Descanso'};
};
const dayBtn = (d, list, top, extra = '') => { const s = dayStatus(d, list); return `<button type="button" class="day ${s.cls} ${extra}" data-a="day" data-d="${d}" aria-label="${esc(fdate(d,{weekday:'long',day:'numeric',month:'long'}) + ': ' + s.label + (s.done.length ? ', entrenado' : ''))}">${top}<small>${esc(s.label)}</small></button>`; };

function recCard(p) {
  return `<div class="item"><div><b>${esc(exById(p.exId).name)}</b><div class="small mut">Completaste ${p.sets} × ${p.reps} con buena técnica. Prueba ${fw(p.to)} (ahora ${fw(p.from)}).${p.big ? ' Es un salto de más del 10 %: baja repeticiones si hace falta.' : ''}</div></div>
  <div class="row">${btn('Aceptar','rec',{ex:p.exId,v:'ok'},'pri sm')}${btn('Rechazar','rec',{ex:p.exId,v:'no'},'sm')}</div></div>`;
}
function workoutRow(w) {
  return `<div class="item"><div><b>${esc(w.name)}</b><div class="small mut">${w.sport ? `${fdate(w.date,{weekday:'short',day:'numeric',month:'short',year:'numeric'})} · ${cardioText(w)}` : `${fdate(w.date,{weekday:'short',day:'numeric',month:'short',year:'numeric'})} · ${plural(w.exercises.filter(e=>setsOf(e).length).length, 'ejercicio')} · ${w.duration ? hm(w.duration) : 'sin duración'} · ${fvol(volume(w))}`}</div></div>${btn('Ver','view',{id:w.id},'sm')}</div>`;
}
function weightSeries(exId) { return exHistory(exId).map(h => ({label:fdate(h.date), value:toU(h.top)})); }

const Views = {
  inicio() {
    const list = live(), wk = monday(today()), days = trainedDays(wk, addDays(wk,6), list).size, goal = S.settings.weeklyGoal;
    const last = list[list.length-1], next = nextPlanned(), recs = pendingRecs(), notes = notices();
    const todayR = routineById(plannedOn(today()));
    const weeks = [...Array(8)].map((_,i) => { const s = addDays(wk, -7*(7-i)); return {label:fdate(s), value:trainedDays(s, addDays(s,6), list).size}; });
    const ids = usedIds(list).sort((a,b) => exHistory(b).length - exHistory(a).length);
    if (!ids.includes(UI.dash)) UI.dash = ids[0];
    const prs = ids.map(id => ({id, r:records(id)})).filter(x => x.r.weight.top > 0).sort((a,b) => b.r.weight.date.localeCompare(a.r.weight.date)).slice(0,5);
    const all = UI.act === 'all', span = all ? list : list.filter(w => w.date >= addDays(today(), -6) && w.date <= today());
    const pct = Math.min(100, Math.round(days/goal*100));
    const push = pct >= 100 ? ['Objetivo cumplido', 'Semana completada. El descanso también cuenta.'] : days ? ['Vas en marcha', `Te ${goal-days === 1 ? 'falta 1 día' : `faltan ${goal-days} días`} para tu objetivo.`] : ['Empieza la semana', 'El primer entrenamiento es el que marca el ritmo.'];
    return `<div class="top">${avatar()}<div style="min-width:0"><h1>Hola${S.profile.username || S.settings.name ? ', ' + esc(S.settings.name || S.profile.username) : ''}</h1><p class="mut">${fdate(today(),{weekday:'long',day:'numeric',month:'long'})}</p></div><img class="mp" src="brand/mp.svg" alt="My Performance"></div>
    <div class="week">${[...Array(7)].map((_,i) => { const d = addDays(wk,i); return dayBtn(d, list, `<span class="small">${d === today() ? 'Hoy' : DAYS[i].slice(0,3)}</span><b>${day(d).getDate()}</b>`); }).join('')}</div>
    <section class="card hero"><div class="ringrow"><div class="ring" style="--p:${pct}" role="img" aria-label="${pct} % del objetivo semanal"><div>${pct}%<small>${days} de ${goal} días</small></div></div><div style="min-width:0"><h2>${push[0]}</h2><p class="mut">${push[1]}</p></div></div>
    <h2>${S.active ? 'Tienes un entrenamiento abierto' : todayR ? 'Hoy toca ' + esc(todayR.name) : 'Hoy no hay rutina programada'}</h2>${btn(S.active ? 'Continuar' : 'Empezar entrenamiento','go',{to:'entrenar'},'pri big')}</section>
    <section class="activity"><div class="row between"><h2>Actividad</h2><div>${btn('7 días','act',{v:'week'},all?'':'on')}${btn('Total','act',{v:'all'},all?'on':'')}</div></div>
    <div class="nums"><div><b>${new Set(span.map(w=>w.date)).size}</b><span>Días</span></div><div><b>${span.length}</b><span>Entrenos</span></div><div><b>${sum(span.map(w => w.exercises.filter(e=>setsOf(e).length).length))}</b><span>Ejercicios</span></div><div><b>${Math.round(sum(span.map(w => w.duration||0))/60)}</b><span>Minutos</span></div></div></section>
    <div class="stats">${stat(`<span class="acc">${list.filter(w => !w.sport && w.date >= wk && w.date <= today()).length}</span>`, 'sesiones de gimnasio esta semana')}${stat(kmTxt(periodKm(wk, today()).km), 'corridos esta semana')}${stat(hm(sum(list.filter(w => w.date >= wk && w.date <= today()).map(w => w.duration||0))), 'actividad esta semana')}${stat(`${metGoals().length}/${S.goals.list.length}`, 'objetivos cumplidos')}${stat(weekStreak(), 'semanas seguidas cumpliendo')}${stat(weekPoints(), 'puntos esta semana')}${stat(earned().length, 'insignias conseguidas')}${stat(hm(sum(list.map(w => w.duration||0))), 'tiempo total')}</div>
    ${card('Progreso del mes', (() => { const m = today().slice(0,8)+'01', l = list.filter(w => w.date >= m && w.date <= today()), g = l.filter(w => !w.sport).length, r = l.filter(w => w.sport === 'running'), b = bestFor(5); return `<div class="row"><span class="pill g">Gimnasio: ${plural(g,'sesión').replace('sesións','sesiones')}</span><span class="pill run">Running: ${kmTxt(sum(r.map(w=>w.km)))} en ${plural(r.length,'carrera')}</span></div>${b ? `<p class="small">Tu mejor 5 km: <b>${clock(b.t)}</b></p>` : ''}<div class="row">${btn('Ir a Running','go',{to:'running'},'sm')}${btn('Ver progreso','go',{to:'progreso'},'sm')}</div>`; })())}
    ${Cloud.cfg && Social.data?.posts.length ? card('Community', `<div class="list">${Social.data.posts.slice(0,3).map(p => `<div class="item"><div><b>@${esc(p.username)}</b><div class="small mut">${esc(p.data?.text)}</div></div></div>`).join('')}</div>${btn('Abrir muro','go',{to:'community'},'sm')}`) : ''}
    ${recs.length ? card('Listo para subir peso', `<div class="list">${recs.map(recCard).join('')}</div>`) : ''}
    ${notes.length ? card('Avisos', `<div class="list">${notes.map(n => `<div class="item"><div><span class="pill ${n.cls}">${n.tag}</span> ${esc(n.text)}</div>${btn('Ver','go',{to:n.go},'sm')}</div>`).join('')}</div>`) : ''}
    <div class="grid">
    ${card('Último y próximo', `<div class="list">${last ? workoutRow(last) : empty('Todavía no has registrado ningún entrenamiento.')}
      ${next ? `<div class="item"><div><b>${esc(next.routine.name)}</b><div class="small mut">Próximo: ${fdate(next.date,{weekday:'long',day:'numeric',month:'short'})}</div></div>${btn('Ver día','day',{d:next.date},'sm')}</div>` : `<div class="item"><div class="mut">Sin sesiones programadas.</div>${btn('Configurar semana','go',{to:'rutinas'},'sm')}</div>`}</div>`)}
    ${card('Días por semana', chart(weeks, {type:'bar', unit:'días'}))}
    ${card('Evolución de pesos', UI.dash ? `<select data-c="dash" aria-label="Ejercicio">${opts(ids.map(id => [id, exById(id).name]), UI.dash)}</select>${chart(weightSeries(UI.dash), {color:'var(--blue)', unit:S.settings.unit})}` : empty('Aparecerá cuando completes series con peso.'))}
    ${card('Récords personales', prs.length ? `<div class="list">${prs.map(x => `<div class="item"><div>${esc(exById(x.id).name)}<div class="small mut">${fdate(x.r.weight.date)}</div></div><b>${fw(x.r.weight.top)}</b></div>`).join('')}</div>` : empty('Tus mejores marcas aparecerán aquí.'))}
    </div>`;
  },

  calendario() {
    const list = live(), [y,m] = UI.month.split('-').map(Number), first = `${UI.month}-01`;
    const start = monday(first), n = new Date(y, m, 0).getDate(), cells = Math.ceil(((day(first).getDay()+6)%7 + n)/7)*7;
    const inMonth = list.filter(w => w.date.startsWith(UI.month)), trained = new Set(inMonth.map(w => w.date)).size;
    const elapsed = UI.month < today().slice(0,7) ? n : UI.month > today().slice(0,7) ? 0 : day(today()).getDate();
    return `<div class="head"><h1>Calendario</h1>${btn('Añadir sesión extra','manual',{d:today()},'pri')}</div>
    <section class="card"><div class="row between">${btn('‹ Anterior','month',{n:-1},'sm')}<h2>${day(first).toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</h2>${btn('Siguiente ›','month',{n:1},'sm')}</div>
    <div class="week">${DAYS.map(d => `<div class="small mut" style="text-align:center">${d.slice(0,2)}</div>`).join('')}${[...Array(cells)].map((_,i) => { const d = addDays(start,i); return dayBtn(d, list, `<b>${day(d).getDate()}</b>`, d.startsWith(UI.month) ? '' : 'other'); }).join('')}</div>
    <p class="small mut">Relleno: entrenado. Borde discontinuo: programado. Toca un día para registrar, mover o consultar.</p></section>
    <div class="stats">${stat(trained,'días entrenados')}${stat(Math.max(0,elapsed-trained),'días de descanso')}</div>
    ${card('Entrenamientos del mes', inMonth.length ? `<div class="list">${[...inMonth].reverse().map(workoutRow).join('')}</div>` : empty('No hay entrenamientos este mes.'))}`;
  },

  rutinas() {
    const ro = [['rest','Descanso'],['optional','Opcional'],...S.plan.routines.map(r => [r.id, r.name])];
    const list = live();
    const cmp = S.plan.routines.map(r => { const w = list.filter(x => x.routineId === r.id); return {r, n:w.length, t:w.length ? sum(w.map(x=>x.duration||0))/w.length : 0, v:w.length ? sum(w.map(volume))/w.length : 0, s:w.length ? sum(w.map(x => sum(x.exercises.map(e=>setsOf(e).length))))/w.length : 0}; }).filter(c => c.n);
    return `<div class="head"><h1>Rutinas</h1>${btn('Nueva rutina','routine',{id:''},'pri')}</div>
    ${card('Mi semana', `<div class="fields">${DAYS.map((d,i) => `<div class="weekday"><label>${d}<select data-c="week" data-i="${i}">${opts(ro, S.plan.week[i])}</select></label>${btn('Elegir músculos','day-muscles',{i},'sm')}</div>`).join('')}</div><p class="small mut">Elige una rutina guardada o combina los músculos que quieras.</p>`)}
    <div class="grid">${S.plan.routines.map(r => card(esc(r.name), `<p class="small mut">${(r.muscles?.length ? r.muscles : [...new Set(r.items.map(i => exById(i.exId).muscle))]).map(esc).join(' · ')}</p><div class="list">${r.items.map((it,i) => `<div class="item"><div>${esc(exById(it.exId).name)}<div class="small mut">${it.sets} × ${it.reps}${it.weight ? ' · '+fw(it.weight) : ''} · ${it.rest} s</div></div><div class="row">${btn('↑','ritem-up',{r:r.id,i},'sm')}${btn('Editar','ritem',{r:r.id,i},'sm')}</div></div>`).join('') || empty('Sin ejercicios.')}</div>
      <div class="row">${btn('Añadir ejercicio','ritem',{r:r.id,i:-1},'sm')}${btn('Renombrar','routine',{id:r.id},'sm')}${btn('Duplicar','routine-dup',{id:r.id},'sm')}${btn('Eliminar','routine-del',{id:r.id},'sm danger')}</div>`)).join('')}</div>
    ${cmp.length ? card('Comparación de rutinas', `<div class="scroll"><table><tr><th>Rutina</th><th>Veces</th><th>Duración media</th><th>Series medias</th><th>Volumen medio</th></tr>${cmp.map(c => `<tr><td>${esc(c.r.name)}</td><td>${c.n}</td><td>${hm(c.t)}</td><td>${num(Math.round(c.s))}</td><td>${fvol(c.v)}</td></tr>`).join('')}</table></div>`) : ''}`;
  },

  ejercicios() {
    return `<div class="head"><h1>Ejercicios</h1>${btn('Crear ejercicio','ex-edit',{id:''},'pri')}</div>
    <div class="fields"><input type="search" data-i="q" value="${esc(UI.q)}" placeholder="Buscar por nombre, máquina o músculo" aria-label="Buscar ejercicio"><select data-c="muscle" aria-label="Grupo muscular">${opts([['','Todos los grupos'],...MUSCLES.map(m=>[m,m])], UI.muscle)}</select><label class="check"><input type="checkbox" data-c="fav" ${UI.fav?'checked':''}>Solo favoritos</label></div>
    <section class="card"><div class="list" id="exlist">${exerciseRows()}</div></section>`;
  },

  progreso() {
    const list = live(), ids = usedIds(list);
    if (!ids.includes(UI.ex)) UI.ex = ids[0];
    let detail = empty('Completa un entrenamiento y aquí verás la evolución de cada ejercicio.');
    if (UI.ex) {
      const h = exHistory(UI.ex), r = records(UI.ex), st = stall(UI.ex), p = progression(UI.ex);
      const dates = [...h].reverse().map(x => [x.wid, fdate(x.date,{day:'numeric',month:'short',year:'2-digit'})]);
      if (!h.some(x => x.wid === UI.cmpA)) UI.cmpA = h[0].wid;
      if (!h.some(x => x.wid === UI.cmpB)) UI.cmpB = h[h.length-1].wid;
      const A = h.find(x => x.wid === UI.cmpA), B = h.find(x => x.wid === UI.cmpB);
      const logs = S.recs.log.filter(x => x.exId === UI.ex);
      const ups = events().filter(e => e.type === 'up' && e.exId === UI.ex);
      const shown = UI.range ? h.filter(x => x.date >= addDays(today(), -UI.range)) : h;
      const ser = f => shown.map(x => ({label:fdate(x.date), value:f(x)}));
      detail = `<div class="stats">${stat(fw(r.weight.top),'peso máximo')}${stat(fw(r.e1.score),'1RM estimado')}${stat(fvol(r.vol.vol),'mejor volumen')}${stat(h.length,'sesiones')}</div>
      ${st ? card('Estancado', `<p>Sin mejorar desde el <b>${fdate(st.since,{day:'numeric',month:'long'})}</b> (${st.sessions} sesiones, ${st.weeks} semanas).</p><ul>${st.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${st.alts.length ? `<p class="small mut">Alternativas para el mismo grupo: ${st.alts.map(esc).join(', ')}.</p>` : ''}<p class="small mut">Últimas sesiones: ${st.last.map(x => `${fdate(x.date)}: ${fw(x.top)} × ${x.reps.join(', ')}`).join(' · ')}</p>`) : ''}
      ${card('Progresión', p.ready ? (pendingRecs().some(x => x.exId === UI.ex) ? `<div class="list">${recCard(p)}</div>` : '<p class="mut">Ya respondiste a la recomendación de la última sesión.</p>') : `<p>Todavía no conviene subir:</p><ul class="mut">${p.why.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`)}
      <select data-c="range" aria-label="Periodo de los gráficos">${opts([[0,'Todo el historial'],[30,'Últimos 30 días'],[90,'Últimos 3 meses'],[365,'Último año']], UI.range)}</select>
      <div class="grid">${card('Peso máximo', chart(ser(x => toU(x.top)), {unit:S.settings.unit}))}${card('1RM estimado', chart(ser(x => toU(x.score)), {color:'var(--blue)', unit:S.settings.unit}))}${card('Repeticiones totales', chart(ser(x => sum(x.reps)), {type:'bar', unit:'reps'}))}${card('Volumen', chart(ser(x => toU(x.vol)), {type:'bar', color:'var(--blue)', unit:S.settings.unit}))}</div>
      ${card('Comparar dos fechas', `<div class="fields"><select data-c="cmpA" aria-label="Primera fecha">${opts(dates, UI.cmpA)}</select><select data-c="cmpB" aria-label="Segunda fecha">${opts(dates, UI.cmpB)}</select></div><div class="scroll"><table><tr><th></th><th>${fdate(A.date)}</th><th>${fdate(B.date)}</th></tr>${[['Peso máximo',x=>fw(x.top)],['Series',x=>x.sets.length],['Repeticiones',x=>x.reps.join(', ')],['Volumen',x=>fvol(x.vol)]].map(([l,f]) => `<tr><td>${l}</td><td>${f(A)}</td><td>${f(B)}</td></tr>`).join('')}</table></div>`)}
      ${card('Historial del ejercicio', `<div class="scroll"><table><tr><th>Fecha</th><th>Series (peso × reps)</th><th>Técnica</th><th>Nota</th></tr>${[...h].reverse().map(x => `<tr><td>${fdate(x.date,{day:'numeric',month:'short',year:'2-digit'})}</td><td>${x.sets.map(s => `${num(toU(s.w))}×${s.r}`).join('  ')}</td><td>${esc(x.e.technique || '—')}</td><td>${esc(x.e.note || '')}</td></tr>`).join('')}</table></div>`)}
      ${ups.length || logs.length ? card('Subidas de peso y decisiones', `<div class="list">${ups.map(e => ({d:e.date, t:`Subiste de ${fw(e.from)} a ${fw(e.to)}`})).concat(logs.map(l => ({d:l.date, t:`${l.status === 'ok' ? 'Aceptaste' : 'Rechazaste'} la propuesta de ${fw(l.to)}`}))).sort((a,b) => b.d.localeCompare(a.d)).map(x => `<div class="item"><div>${esc(x.t)}</div><span class="mut small">${fdate(x.d)}</span></div>`).join('')}</div>`) : ''}`;
    }
    return `<div class="head"><h1>Progreso</h1></div>
    ${ids.length ? `<select data-c="ex" aria-label="Ejercicio">${opts(ids.map(id => [id, exById(id).name]), UI.ex)}</select>` : ''}${detail}
    ${list.length ? card('Volumen por entrenamiento', chart(list.slice(-30).map(w => ({label:fdate(w.date), value:toU(volume(w))})), {type:'bar', unit:S.settings.unit})) : ''}
    ${card('Historial completo', list.length ? `<div class="list">${[...list].reverse().map(workoutRow).join('')}</div>` : empty('Vacío por ahora.'))}`;
  },

  informes() {
    const week = UI.report === 'week'; let from, to, pf, pt, title;
    if (week) { from = addDays(monday(today()), 7*UI.offset); to = addDays(from,6); pf = addDays(from,-7); pt = addDays(from,-1); title = `${fdate(from)} – ${fdate(to)}`; }
    else { const t = day(today()), a = new Date(t.getFullYear(), t.getMonth()+UI.offset, 1, 12); from = iso(a); to = iso(new Date(a.getFullYear(), a.getMonth()+1, 0, 12)); pt = addDays(from,-1); pf = pt.slice(0,8)+'01'; title = a.toLocaleDateString('es-ES',{month:'long',year:'numeric'}); }
    const c = periodStats(from,to), p = periodStats(pf,pt);
    const delta = (a,b) => !b ? (a ? 'sin periodo anterior' : '—') : `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a-b)/b*100))} % vs anterior`;
    const names = ids => [...new Set(ids)].map(id => exById(id).name);
    const ul = (a, none) => a.length ? `<div class="list">${a.map(x => `<div class="item"><div>${esc(x)}</div></div>`).join('')}</div>` : empty(none);
    const ups = c.ev.filter(e => e.type === 'up'), prs = c.ev.filter(e => e.type === 'pr');
    const stalled = usedIds().map(stall).filter(Boolean);
    const gains = usedIds(c.list).map(id => { const h = exHistory(id, c.list), before = exHistory(id).filter(x => x.date < from).pop() || h[0]; return {id, pct:before.score ? (Math.max(...h.map(x=>x.score))-before.score)/before.score*100 : 0}; }).filter(x => x.pct > 0).sort((a,b) => b.pct-a.pct);
    const musclePct = {}; gains.forEach(g => (musclePct[exById(g.id).muscle] ||= []).push(g.pct));
    const buckets = week ? [...Array(7)].map((_,i) => { const d = addDays(from,i); return {label:DAYS[i].slice(0,3), value:toU(sum(c.list.filter(w=>w.date===d).map(volume)))}; })
      : [...Array(6)].map((_,i) => { const s = addDays(monday(to), -7*(5-i)); return {label:fdate(s), value:toU(sum(live().filter(w => w.date >= s && w.date <= addDays(s,6)).map(volume)))}; });
    const max = Math.max(1, ...Object.values(c.muscles));
    const advice = [];
    if (!week) {
      const goal = S.settings.weeklyGoal, avg = c.days / Math.max(1, daysBetween(from, to < today() ? to : today()) / 7 + 1/7);
      if (c.sessions && avg < goal) advice.push(`Media de ${num(Math.round(avg*10)/10)} días por semana frente a un objetivo de ${goal}: reserva los días fijos en tu agenda.`);
      const miss = MUSCLES.filter(m => !c.muscles[m]); if (c.sessions && miss.length) advice.push(`Sin series de: ${miss.join(', ')}. Inclúyelos en alguna rutina.`);
      if (stalled.length) advice.push(`Revisa ${stalled.slice(0,3).map(s => exById(s.exId).name).join(', ')}.`);
      if (c.sessions && !advice.length) advice.push('Mantén el plan actual y anota técnica y esfuerzo para afinar las propuestas.');
    }
    const done = S.goals.list.filter(g => goalProgress(g).pct >= 100);
    return `<div class="head"><h1>Informes</h1><div class="row">${btn('Semanal','report',{v:'week'},week?'pri sm':'sm')}${btn('Mensual','report',{v:'month'},week?'sm':'pri sm')}</div></div>
    <div class="row between">${btn('‹','offset',{n:-1},'sm')}<h2>${title}</h2>${btn('›','offset',{n:1},'sm')}</div>
    <div class="stats">${stat(c.days, 'días · '+delta(c.days,p.days))}${stat(c.sessions, 'entrenamientos · '+delta(c.sessions,p.sessions))}${stat(c.exercises, 'ejercicios · '+delta(c.exercises,p.exercises))}${stat(hm(c.time), 'tiempo · '+delta(c.time,p.time))}${stat(fvol(c.vol), 'volumen · '+delta(c.vol,p.vol))}</div>
    <div class="grid">${card(week?'Volumen por día':'Evolución del volumen', chart(buckets, {type:'bar', unit:S.settings.unit}))}
    ${card('Series por grupo muscular', Object.keys(c.muscles).length ? Object.entries(c.muscles).sort((a,b)=>b[1]-a[1]).map(([m,n]) => `<div><div class="row between small"><span>${esc(m)}</span><span class="mut">${n} series${musclePct[m] ? ` · +${Math.round(sum(musclePct[m])/musclePct[m].length)} %` : ''}</span></div>${progressBar(Math.round(n/max*100))}</div>`).join('') : empty('Sin series en este periodo.'))}
    ${card('Pesos que has aumentado', ul(ups.map(e => `${exById(e.exId).name}: ${fw(e.from)} → ${fw(e.to)}`), 'Ninguna subida en este periodo.'))}
    ${card('Ejercicios con mayor mejora', ul(gains.slice(0,6).map(g => `${exById(g.id).name}: +${num(Math.round(g.pct*10)/10)} %`), 'Aún no hay mejoras que comparar.'))}
    ${card('Récords conseguidos', ul(prs.map(e => `${exById(e.exId).name}: récord de ${e.what} (${fw(e.value)})`), 'Sin récords nuevos.'))}
    ${card('Estancados ahora', ul(names(stalled.map(s=>s.exId)), 'Nada estancado.'))}
    ${week ? '' : card('Objetivos conseguidos (estado actual)', ul(done.map(g => goalProgress(g).label), 'Ninguno al 100 % ahora mismo.')) + card('Para el mes siguiente', ul(advice, 'Registra entrenamientos para recibir recomendaciones.'))}</div>`;
  },

  objetivos() {
    return `<div class="head"><h1>Objetivos</h1>${btn('Nuevo objetivo','goal',{},'pri')}</div>
    <div class="grid">${S.goals.list.map(g => { const p = goalProgress(g); return card('', `<div class="row between"><h3>${esc(p.label)}</h3><b class="clock ${p.pct>=100?'acc':''}">${p.pct}%</b></div>${progressBar(p.pct)}<div class="row between"><span class="mut small">${p.now}</span>${btn('Eliminar','goal-del',{id:g.id},'sm danger')}</div>`); }).join('') || card('', empty('Crea tu primer objetivo, por ejemplo ir 4 días por semana.'))}</div>`;
  },

  cuerpo() {
    const e = [...S.body.entries].sort((a,b) => a.date.localeCompare(b.date));
    const M = [['weight','Peso corporal',S.settings.unit],['chest','Pecho','cm'],['waist','Cintura','cm'],['hips','Cadera','cm'],['arm','Brazo','cm'],['thigh','Muslo','cm']];
    const val = (x,k) => k === 'weight' ? toU(x[k]) : x[k];
    return `<div class="head"><h1>Cuerpo</h1>${btn('Registrar medidas','body',{},'pri')}</div>
    <div class="grid">${M.filter(([k]) => e.some(x => x[k])).map(([k,l,u]) => card(`${l} (${u})`, chart(e.filter(x=>x[k]).map(x => ({label:fdate(x.date), value:val(x,k)})), {unit:u}))).join('')}</div>
    ${card('Registros', e.length ? `<div class="list">${[...e].reverse().map(x => `<div class="item"><div>${fdate(x.date,{day:'numeric',month:'short',year:'numeric'})}<div class="small mut">${M.filter(([k])=>x[k]).map(([k,l,u]) => `${l} ${num(val(x,k))} ${u}`).join(' · ')}</div></div>${btn('Eliminar','body-del',{id:x.id},'sm danger')}</div>`).join('')}</div>` : empty('Anota tu peso o medidas para ver su evolución.'))}
    ${card('Fotos de progreso', Assets ? `<label>Añadir foto<input type="file" accept="image/*" data-c="photo"></label><div class="photos">${S.body.photos.map(p => `<figure style="margin:0"><img src="/_blob/${esc(p.id)}" alt="Foto del ${fdate(p.date)}"><figcaption class="row between small">${fdate(p.date)}${btn('Borrar','photo-del',{id:p.id},'x')}</figcaption></figure>`).join('')}</div>` : empty('Las fotos no están disponibles en esta vista.'))}`;
  },

  ajustes() {
    const trash = S.workouts.filter(w => w.deleted);
    return `<div class="head"><h1>Perfil y ajustes</h1></div>
    ${pointsCard()}${badgesCard()}
    <form id="settings" class="card"><h2>Datos y preferencias</h2><div class="fields">${settingsFields().filter(f=>f.type!=='check').map(field).join('')}</div>${settingsFields().filter(f=>f.type==='check').map(field).join('')}<button class="pri">Guardar ajustes</button></form>
    ${Cloud.cfg && Cloud.session ? card('Mi cuenta', `<p class="mut">${esc(Cloud.session.email)}</p><p class="small">${Cloud.pending() ? `<span class="pill w">${plural(Cloud.pending(),'cambio')} sin subir</span>` : '<span class="pill g">Sin cambios pendientes</span>'}</p><div class="row">${btn('Probar conexión','cloud-test')}${btn('Sincronizar','cloud-sync')}${btn('Cerrar sesión','logout')}${btn('Eliminar cuenta y datos','delete-account',{},'danger')}</div>`) : ''}
    ${card('Sobre los avisos', '<p class="mut">Los avisos se ven dentro de la app. El fin del descanso suena y, en móviles compatibles, vibra, siempre que la app siga abierta en pantalla. Con el móvil bloqueado o la app cerrada no puede avisarte: esta página no envía notificaciones push. Sube el volumen multimedia; en iPhone el interruptor de silencio puede anular el sonido y no hay vibración.</p>')}
    ${card('Exportar y copias', `<div class="row">${btn('Descargar CSV (Excel)','csv',{},'pri')}${btn('Copia de seguridad (JSON)','backup')}</div><label>Restaurar una copia<input type="file" accept=".json,application/json" data-c="restore"></label><p class="small mut">Las fotos no van dentro de la copia.</p>`)}
    ${card('Papelera', trash.length ? `<div class="list">${trash.map(w => `<div class="item"><div>${esc(w.name)}<div class="small mut">${fdate(w.date)}</div></div><div class="row">${btn('Recuperar','restore-w',{id:w.id},'sm')}${btn('Borrar del todo','purge',{id:w.id},'sm danger')}</div></div>`).join('')}</div>` : empty('Vacía. Lo que elimines se puede recuperar desde aquí.'))}`;
  },

  mas() {
    return `<div class="head"><h1>Más</h1></div><div class="grid">${[['rutinas','Rutinas y semana'],['progreso','Progreso'],['ejercicios','Ejercicios'],['informes','Informes'],['objetivos','Objetivos'],['cuerpo','Cuerpo y fotos'],['ajustes','Perfil y ajustes']].map(([k,l]) => btn(l,'go',{to:k},'big')).join('')}</div>`;
  }
};
function exerciseRows() {
  const q = UI.q.toLowerCase();
  const l = visibleExercises().filter(e => (!q || `${e.name} ${e.muscle} ${e.machine}`.toLowerCase().includes(q)) && (!UI.muscle || e.muscle === UI.muscle) && (!UI.fav || S.library.favs.includes(e.id)))
    .sort((a,b) => S.library.favs.includes(b.id) - S.library.favs.includes(a.id) || a.name.localeCompare(b.name,'es'));
  return l.map(e => `<div class="item"><div><b>${esc(e.name)}</b><div class="small mut">${esc(e.muscle)}${e.machine ? ' · '+esc(e.machine) : ''}</div></div><div class="row">${btn(S.library.favs.includes(e.id)?'★':'☆','fav',{id:e.id},'sm')}${btn('Ficha','ex-info',{id:e.id},'sm')}${btn('Editar','ex-edit',{id:e.id},'sm')}${btn('Duplicar','ex-dup',{id:e.id},'sm')}${btn('Eliminar','ex-del',{id:e.id},'sm danger')}</div></div>`).join('') || empty('Ningún ejercicio coincide. Puedes crearlo.');
}
function settingsFields() {
  const s = S.settings;
  return [{name:'name',label:'Nombre',value:s.name},{name:'birth',label:'Fecha de nacimiento',type:'date',value:s.birth},{name:'height',label:'Altura (cm)',type:'number',min:50,max:260,value:s.height},
  {name:'unit',label:'Unidad de peso',type:'select',options:[['kg','Kilos (kg)'],['lb','Libras (lb)']],value:s.unit},
  {name:'weeklyGoal',label:'Días de gimnasio por semana',type:'number',step:1,min:1,max:7,required:true,value:s.weeklyGoal},
  {name:'reviewEvery',label:'Revisar progresión cada (sesiones)',type:'number',step:1,min:1,max:10,required:true,value:s.reviewEvery},
  {name:'stallSessions',label:'Estancado tras (sesiones)',type:'number',step:1,min:3,max:12,required:true,value:s.stallSessions},
  {name:'defaultRest',label:'Descanso por defecto (s)',type:'number',step:1,min:10,max:600,required:true,value:s.defaultRest},
  {name:'nWeekly',label:'Aviso semanal',type:'check',value:s.nWeekly},{name:'nImprove',label:'Avisar cuando mejore',type:'check',value:s.nImprove},{name:'nStall',label:'Recordar ejercicios estancados',type:'check',value:s.nStall},
  {name:'sound',label:'Sonido al acabar el descanso',type:'check',value:s.sound},{name:'vibrate',label:'Vibración al acabar el descanso',type:'check',value:s.vibrate}];
}
