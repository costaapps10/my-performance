'use strict';
// RUNNING: registro manual y GPS, mapa, estadísticas, marcas y objetivos
const runs = () => live().filter(w => w.sport === 'running');
const paceTxt = sec => { const s = Math.round(sec); return isFinite(s) && s > 0 ? `${Math.floor(s/60)}:${pad(s%60)} min/km` : '—'; };
const kmTxt = k => `${num(Math.round(k*100)/100)} km`;
const bodyKg = () => { const e = [...S.body.entries].filter(x => x.weight).sort((a,b) => a.date.localeCompare(b.date)).pop(); return e ? e.weight : null; };
const estKcal = (sport, km) => bodyKg() ? Math.round(km * bodyKg() * (sport === 'running' ? 1.036 : .35)) : null;
const FEEL = [['','Sin valorar'],[1,'1 · Muy mal'],[2,'2 · Mal'],[3,'3 · Normal'],[4,'4 · Bien'],[5,'5 · Genial']];

// Mejor tiempo para una distancia, estimado con el ritmo medio de carreras iguales o más largas
function bestFor(dist, list = runs()) {
  const c = list.filter(w => w.km >= dist * .995 && w.duration).map(w => ({w, t:w.duration / w.km * dist}));
  return c.length ? c.reduce((a,b) => b.t < a.t ? b : a) : null;
}
function metGoals() { return S.goals.list.filter(g => goalProgress(g).pct >= 100).map(g => g.id); }
function saveActivity(w) {
  const before = metGoals();
  reward(() => Store.putWorkout(w));
  const won = S.goals.list.filter(g => !before.includes(g.id) && goalProgress(g).pct >= 100);
  toast(won.length ? `¡Objetivo conseguido! ${goalProgress(won[0]).label}` : 'Actividad guardada.');
}
function cardioForm(id, preset) {
  const old = S.workouts.find(x => x.id === id), w = old || preset || {};
  const n = (name,label,value,extra={}) => ({name,label,type:'number',min:0,max:100000,value:value ?? '',...extra});
  formModal(old ? 'Editar actividad' : preset ? 'Guardar carrera' : 'Registrar actividad', [
    {name:'sport',label:'Deporte',type:'select',options:Object.entries(SPORT_NAMES),value:w.sport},
    {name:'date',label:'Fecha',type:'date',required:true,value:w.date || today(),max:today()},
    {name:'time',label:'Hora de inicio',type:'time',value:w.time || ''},
    n('km','Distancia (km)',w.km,{required:true,min:0.01,max:1000}),
    n('min','Duración (minutos)',w.duration ? Math.round(w.duration/6)/10 : '',{required:true,min:0.1,max:3000}),
    n('vmax','Velocidad máxima (km/h, opcional)',w.vmax,{max:150}),
    n('elevUp','Desnivel positivo (m)',w.elevUp), n('elevDown','Desnivel negativo (m)',w.elevDown),
    n('kcal',`Calorías estimadas (vacío: ${bodyKg() ? 'se calculan' : 'registra tu peso en Cuerpo'})`,w.kcal),
    {name:'feel',label:'Cómo me he sentido',type:'select',options:FEEL,value:w.feel},
    {name:'routeName',label:'Nombre de la ruta (opcional)',value:w.routeName || ''},
    {name:'notes',label:'Comentarios',type:'textarea',value:w.notes || ''}], v => {
    if (!(v.km > 0) || !(v.min > 0) || v.date > today()) { toast('Revisa distancia, duración y fecha.'); return false; }
    const {min, ...rest} = v;
    saveActivity({...w, ...rest, id:old ? old.id : uid(), name:SPORT_NAMES[v.sport], duration:Math.round(min*60), kcal:v.kcal ?? estKcal(v.sport, v.km), routineId:'', exercises:[]});
    if (preset) Run.clear();
  });
}

// Distancia entre dos puntos [lat, lng] en metros
function meters(a, b) {
  const r = Math.PI/180, x = Math.sin((b[0]-a[0])*r/2)**2 + Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;
  return 12742000 * Math.asin(Math.sqrt(x));
}
// Reduce puntos para que la ruta quepa en la base de datos
const thin = (pts, max = 1500) => pts.length <= max ? pts : pts.filter((_,i) => i % Math.ceil(pts.length/max) === 0 || i === pts.length-1);
// Quita los primeros y últimos metros al compartir, para no revelar de dónde sales
function trimRoute(pts, m = 200) {
  const cut = list => { let d = 0, i = 1; while (i < list.length && d < m) { d += meters(list[i-1], list[i]); i++; } return list.slice(i-1); };
  return cut(cut(pts).reverse()).reverse();
}
// Mapa propio: teselas de OpenStreetMap solo en la versión publicada
function routeMap(pts) {
  if (!pts || pts.length < 2) return '';
  const W = 360, H = 240, mx = lng => (lng+180)/360, my = lat => { const s = Math.sin(lat*Math.PI/180); return .5 - Math.log((1+s)/(1-s))/(4*Math.PI); };
  const xs = pts.map(p => mx(p[1])), ys = pts.map(p => my(p[0]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const z = Math.max(2, Math.min(17, Math.floor(Math.log2(Math.min((W-40)/((x1-x0)*256 || 1e-9), (H-40)/((y1-y0)*256 || 1e-9))))));
  const k = 256 * 2**z, left = (x0+x1)/2*k - W/2, top = (y0+y1)/2*k - H/2, at = i => `${(xs[i]*k-left).toFixed(1)},${(ys[i]*k-top).toFixed(1)}`;
  let tiles = '';
  if (window.MP_CONFIG) for (let tx = Math.floor(left/256); tx*256 < left+W; tx++) for (let ty = Math.floor(top/256); ty*256 < top+H; ty++) tiles += `<image href="https://tile.openstreetmap.org/${z}/${tx}/${ty}.png" x="${tx*256-left}" y="${ty*256-top}" width="256" height="256"/>`;
  const dot = (i, fill) => { const [x,y] = at(i).split(','); return `<circle cx="${x}" cy="${y}" r="6" fill="${fill}" stroke="#121312" stroke-width="2"/>`; };
  return `<svg class="map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Recorrido">${tiles}<polyline points="${pts.map((_,i) => at(i)).join(' ')}" fill="none" stroke="#121312" stroke-width="7" stroke-linejoin="round"/><polyline points="${pts.map((_,i) => at(i)).join(' ')}" fill="none" stroke="#c6f432" stroke-width="4" stroke-linejoin="round"/>${dot(0,'#fff')}${dot(pts.length-1,'#c6f432')}</svg>${tiles ? '<p class="small mut">Mapa © colaboradores de OpenStreetMap</p>' : ''}`;
}

// Grabación GPS; el borrador se guarda en el dispositivo en cada punto
const Run = {
  d:null, watch:null,
  restore() { this.d = Store.local('run'); if (this.d) Object.assign(this.d, {paused:true, since:null, acc:this.d.saved ?? this.d.acc}); },
  elapsed() { const d = this.d; return d ? d.acc + (d.since ? (Date.now()-d.since)/1000 : 0) : 0; },
  keep() { if (this.d) this.d.saved = this.elapsed(); Store.local('run', this.d); },
  start() {
    if (!navigator.geolocation) return toast('Este dispositivo no ofrece GPS.');
    const now = new Date();
    this.d ||= {date:today(), time:pad(now.getHours())+':'+pad(now.getMinutes()), m:0, acc:0, since:null, paused:false, pts:[], last:null, vmax:0, up:0, down:0, alt:null, status:'Buscando señal GPS…'};
    this.d.paused = false; this.d.last = null; this.d.since = Date.now();
    this.watch = navigator.geolocation.watchPosition(p => this.point(p), e => {
      this.d && (this.d.status = e.code === 1 ? 'Permiso de ubicación denegado. Actívalo en los ajustes del navegador.' : 'Sin señal GPS.');
      if (e.code === 1) this.pause(); render();
    }, {enableHighAccuracy:true, maximumAge:0, timeout:20000});
    wake(); this.keep(); render();
  },
  point(pos) {
    const d = this.d, c = pos.coords; if (!d || d.paused) return;
    if (c.accuracy > 35) { d.status = `Señal débil (±${Math.round(c.accuracy)} m)`; return; }
    d.status = `GPS activo (±${Math.round(c.accuracy)} m)`;
    const p = [+c.latitude.toFixed(6), +c.longitude.toFixed(6)], t = pos.timestamp;
    if (d.last) {
      const dist = meters(d.last.p, p), dt = (t - d.last.t)/1000;
      if (dist < 4 || dt <= 0) return;
      const v = dist/dt*3.6;
      if (v > 45) return; // salto imposible corriendo
      d.m += dist;
      if (dt >= 2) d.vmax = Math.max(d.vmax, v);
    }
    d.last = {p, t}; d.pts.push(p);
    if (c.altitude != null && (c.altitudeAccuracy ?? 99) <= 20) {
      if (d.alt == null) d.alt = c.altitude;
      else if (Math.abs(c.altitude - d.alt) >= 5) { c.altitude > d.alt ? d.up += c.altitude-d.alt : d.down += d.alt-c.altitude; d.alt = c.altitude; }
    }
    this.keep(); this.paint();
  },
  pause() { const d = this.d; if (!d) return; d.acc = this.elapsed(); d.since = null; d.paused = true; this.halt(); this.keep(); render(); },
  halt() { if (this.watch != null) navigator.geolocation.clearWatch(this.watch); this.watch = null; },
  clear() { this.halt(); this.d = null; Store.local('run', null); },
  stop() {
    this.pause(); const d = this.d;
    if (d.m < 20) return confirmBox('Carrera muy corta', 'No se han registrado al menos 20 metros.', 'Descartar', () => { this.clear(); render(); });
    cardioForm(null, {sport:'running', date:d.date, time:d.time, km:Math.round(d.m/10)/100, duration:Math.round(d.acc), vmax:Math.round(d.vmax*10)/10 || null,
      elevUp:d.alt == null ? null : Math.round(d.up), elevDown:d.alt == null ? null : Math.round(d.down), points:thin(d.pts).map(([a,b]) => ({a,b}))});
  },
  paint() {
    const d = this.d, el = $('#run-live'); if (!d || !el) return;
    const km = d.m/1000, t = this.elapsed();
    el.innerHTML = `<div class="stats">${stat(num(Math.round(km*100)/100),'km')}${stat(clock(t),'tiempo')}${stat(km > .05 ? paceTxt(t/km).replace(' min/km','') : '—','ritmo (min/km)')}</div><p class="small mut">${esc(d.status)}</p>`;
  }
};
// Firestore no admite listas anidadas: los puntos se guardan como {a, b}
const routeOf = w => (w.points || []).map(p => [p.a, p.b]);
setInterval(() => { if (Run.d && !Run.d.paused) { Run.keep(); Run.paint(); } }, 1000);

function periodKm(from, to) { const l = runs().filter(w => w.date >= from && w.date <= to); return {km:sum(l.map(w => w.km)), t:sum(l.map(w => w.duration)), n:l.length}; }
Views.running = () => {
  const list = runs(), wk = monday(today()), m0 = today().slice(0,8)+'01', prevM = addDays(m0,-1).slice(0,8)+'01';
  const week = periodKm(wk, today()), lastWeek = periodKm(addDays(wk,-7), addDays(wk,-1)), month = periodKm(m0, today()), lastMonth = periodKm(prevM, addDays(m0,-1)), year = periodKm(today().slice(0,4)+'-01-01', today());
  const all = periodKm('0000', today()), diff = (a,b) => b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a-b)/b*100))} %` : 'sin referencia';
  const longest = list.length ? Math.max(...list.map(w => w.km)) : 0;
  const weeks = [...Array(8)].map((_,i) => { const s = addDays(wk,-7*(7-i)); return {label:fdate(s), value:Math.round(periodKm(s, addDays(s,6)).km*10)/10}; });
  const goals = S.goals.list.filter(g => g.type.startsWith('run_'));
  const d = Run.d, favs = list.filter(w => w.fav), withRoute = [...list].reverse();
  if (!list.some(w => w.id === UI.runA)) UI.runA = withRoute[0]?.id;
  if (!list.some(w => w.id === UI.runB)) UI.runB = withRoute[1]?.id || withRoute[0]?.id;
  const A = list.find(w => w.id === UI.runA), B = list.find(w => w.id === UI.runB);
  const names = withRoute.map(w => [w.id, `${fdate(w.date)} · ${kmTxt(w.km)}${w.routeName ? ' · '+w.routeName : ''}`]);
  const row = w => `<div class="item"><div><b>${esc(w.routeName || 'Carrera')}</b><div class="small mut">${fdate(w.date,{day:'numeric',month:'short',year:'numeric'})}${w.time ? ' '+esc(w.time) : ''} · ${cardioText(w)}</div></div><div class="row">${btn(w.fav?'★':'☆','run-fav',{id:w.id},'sm')}${btn('Ver','view',{id:w.id},'sm')}</div></div>`;
  const inArtifact = !window.MP_CONFIG;
  return `<div class="head"><h1>Running</h1>${btn('Añadir a mano','cardio',{},'sm')}</div>
  <section class="card hero"><h2>${d ? (d.paused ? 'Carrera en pausa' : 'Carrera en curso') : 'Salir a correr'}</h2>
  ${d ? `<div id="run-live"></div><div class="row">${d.paused ? btn('Reanudar','run-start',{},'pri') : btn('Pausar','run-pause',{},'pri')}${btn('Terminar','run-stop')}${btn('Descartar','run-discard',{},'danger')}</div><p class="small mut">Deja la pantalla encendida: con el móvil bloqueado el navegador deja de medir.</p>`
    : inArtifact ? '<p class="mut">El GPS solo funciona en la versión publicada en tu web. Aquí puedes anotar tus carreras a mano.</p>' : `${btn('Empezar con GPS','run-start',{},'pri big')}<p class="small mut">Se te pedirá permiso de ubicación solo al empezar.</p>`}</section>
  <div class="stats">${stat(kmTxt(week.km), 'esta semana · '+diff(week.km,lastWeek.km))}${stat(kmTxt(month.km), 'este mes · '+diff(month.km,lastMonth.km))}${stat(kmTxt(year.km),'este año')}${stat(kmTxt(all.km),'acumulado')}${stat(all.km ? paceTxt(all.t/all.km).replace(' min/km','') : '—','ritmo medio (min/km)')}${stat(kmTxt(longest),'carrera más larga')}</div>
  <div class="grid">${card('Kilómetros por semana', chart(weeks, {type:'bar', unit:'km'}))}
  ${card('Distancia por carrera', chart(list.slice(-20).map(w => ({label:fdate(w.date), value:w.km})), {unit:'km'}))}
  ${card('Mejores marcas', `<div class="list">${[[1,'1 km'],[5,'5 km'],[10,'10 km'],[20,'20 km'],[21.097,'Media maratón']].map(([km,l]) => { const b = bestFor(km); return `<div class="item"><div>${l}<div class="small mut">${b ? fdate(b.w.date) : 'sin registro'}</div></div><b>${b ? clock(b.t) : '—'}</b></div>`; }).join('')}</div><p class="small mut">Estimadas con el ritmo medio de cada carrera.</p>`)}
  ${card('Objetivos de running', `${goals.map(g => { const p = goalProgress(g); return `<div><div class="row between small"><span>${esc(p.label)}</span><span>${p.pct} %</span></div>${progressBar(p.pct)}<p class="small mut">${p.now}</p></div>`; }).join('') || empty('Sin objetivos de running todavía.')}${btn('Nuevo objetivo','goal',{kind:'run_dist'},'sm')}`)}</div>
  ${A && B && A !== B ? card('Comparar recorridos', `<div class="fields"><select data-c="runA" aria-label="Primera carrera">${opts(names,UI.runA)}</select><select data-c="runB" aria-label="Segunda carrera">${opts(names,UI.runB)}</select></div><div class="scroll"><table><tr><th></th><th>${fdate(A.date)}</th><th>${fdate(B.date)}</th></tr>${[['Distancia',w=>kmTxt(w.km)],['Tiempo',w=>clock(w.duration)],['Ritmo',w=>paceTxt(w.duration/w.km)],['Desnivel +',w=>w.elevUp == null ? '—' : w.elevUp+' m']].map(([l,f]) => `<tr><td>${l}</td><td>${f(A)}</td><td>${f(B)}</td></tr>`).join('')}</table></div><div class="grid">${routeMap(routeOf(A))}${routeMap(routeOf(B))}</div>`) : ''}
  ${favs.length ? card('Rutas favoritas', `<div class="list">${[...favs].reverse().map(row).join('')}</div>`) : ''}
  ${card('Historial', list.length ? `<div class="list">${withRoute.map(row).join('')}</div>` : empty('Tu primera carrera aparecerá aquí.'))}`;
};
