'use strict';
// Community: perfil deportivo, logros, running y ciclismo, y compartir como imagen o texto
const SPORTS = ['Gimnasio','Running','Ciclismo','Natación','Fútbol','Otro'];
const SPORT_NAMES = {running:'Running', cycling:'Ciclismo'};

function avatar() {
  const p = S.profile, letter = (S.settings.name || p.username || 'MP').trim().slice(0, p.username || S.settings.name ? 1 : 2).toUpperCase();
  return p.photo ? `<img class="avatar" src="/_blob/${esc(p.photo)}" alt="Tu foto de perfil">` : `<span class="avatar" aria-hidden="true">${esc(letter)}</span>`;
}
function cardioText(w) {
  const sec = w.duration, parts = [`${num(w.km)} km`, clock(sec)];
  if (w.sport === 'running') { const pace = Math.round(sec / w.km); parts.push(`${Math.floor(pace/60)}:${pad(pace%60)} min/km`); }
  else parts.push(`${num(Math.round(w.km / sec * 36000) / 10)} km/h`);
  return parts.join(' · ');
}
function achievements() {
  const list = live(), km = Math.max(0, ...list.filter(w => w.sport === 'running').map(w => w.km)), prs = events().filter(e => e.type === 'pr').length;
  return [['Primer entreno','Registra uno',list.length >= 1],['10 entrenos',`${Math.min(10,list.length)} de 10`,list.length >= 10],['50 entrenos',`${Math.min(50,list.length)} de 50`,list.length >= 50],
    ['Primer récord','Supera una marca',prs >= 1],['4 semanas seguidas',`${Math.min(4,weekStreak())} de 4`,weekStreak() >= 4],['5 km corriendo',`Mejor: ${num(km)} km`,km >= 5]];
}

Views.community = () => {
  if (Cloud.cfg) return socialView();
  const p = S.profile, list = live(), recent = list.slice(-6).reverse();
  return `<div class="head"><h1>Community</h1></div>
  <section class="card hero"><div class="row">${avatar()}<div style="min-width:0;flex:1"><h2>${p.username ? '@' + esc(p.username) : 'Tu perfil deportivo'}</h2><p class="small mut">${p.sports.map(esc).join(' · ') || 'Elige tus deportes'}</p></div>${btn('Editar perfil','profile',{},'sm')}</div>
  ${p.goal ? `<p>${esc(p.goal)}</p>` : ''}<p class="small"><span class="pill g">Privado</span> Nada se comparte hasta que tú lo envíes.</p>
  ${Assets ? `<label>Foto de perfil (opcional)<input type="file" accept="image/*" data-c="avatar"></label>` : ''}</section>
  <div class="stats">${stat(list.length,'entrenamientos')}${stat(num(Math.round(sum(list.map(w=>w.km||0))*10)/10),'km recorridos')}${stat(events().filter(e=>e.type==='pr').length,'récords')}</div>
  ${card('Compartir', `<p class="small mut">Crea una imagen para enviarla por WhatsApp, Instagram o donde quieras.</p><div class="list">${recent.map(w => `<div class="item"><div>${esc(w.name)}<div class="small mut">${fdate(w.date)}</div></div>${btn('Compartir','share',{id:w.id},'pri sm')}</div>`).join('') || empty('Cuando guardes un entrenamiento, podrás compartirlo aquí.')}</div>
    ${S.plan.routines.length ? `<label>Rutina<select id="shr">${opts(S.plan.routines.map(r=>[r.id,r.name]))}</select></label><div class="row">${btn('Compartir rutina','share-routine',{},'sm')}</div>` : ''}`)}
  ${card('Logros', `<div class="grid">${achievements().map(([t,s,got]) => `<div class="badge ${got?'got':''}">${icon('cup')}<div><b>${t}</b><div class="small mut">${got ? 'Conseguido' : s}</div></div></div>`).join('')}</div>`)}
  ${card('Amigos, muro y retos', '<p class="mut">Todavía no están disponibles. Necesitan que otras personas puedan entrar con su propia cuenta, y esta versión de la app es solo tuya.</p>')}`;
};

// Tarjeta 1080×1350 dibujada en el navegador, sin ubicación ni datos que no elijas
async function shareImage(title, sub, rows) {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  g.fillStyle = '#121312'; g.fillRect(0,0,1080,1350);
  const glow = g.createRadialGradient(950,80,0,950,80,800); glow.addColorStop(0,'#c6f43244'); glow.addColorStop(1,'#c6f43200'); g.fillStyle = glow; g.fillRect(0,0,1080,1350);
  g.strokeStyle = '#c6f43226'; [760,830,960].forEach(x => { g.beginPath(); g.moveTo(x,0); g.lineTo(x-500,700); g.stroke(); });
  const logo = new Image(); logo.src = 'brand/mp.svg';
  try { await logo.decode(); g.drawImage(logo, 70, 70, 230, 109); } catch (e) {}
  const fit = (t, max) => { t = String(t); if (g.measureText(t).width <= max) return t; while (t && g.measureText(t+'…').width > max) t = t.slice(0,-1); return t+'…'; };
  g.fillStyle = '#f6f8f3'; g.font = 'italic 800 68px Montserrat, Arial'; g.fillText(fit(title, 940), 70, 300);
  g.fillStyle = '#c6f432'; g.font = '600 34px "Plus Jakarta Sans", Arial'; g.fillText(fit(sub, 940), 70, 360);
  let y = 440;
  const shown = rows.slice(0, rows.length > 8 ? 7 : 8);
  for (const [a,b] of shown) {
    g.fillStyle = '#1b1d1b'; g.fillRect(60, y, 960, 92);
    g.fillStyle = '#f6f8f3'; g.font = '700 32px "Plus Jakarta Sans", Arial'; g.fillText(fit(a, 900), 90, y+38);
    g.fillStyle = '#a0a79c'; g.font = '500 28px "Plus Jakarta Sans", Arial'; g.fillText(fit(b, 900), 90, y+76);
    y += 100;
  }
  if (rows.length > shown.length) { g.fillStyle = '#a0a79c'; g.fillText(`y ${rows.length - shown.length} más`, 90, y+36); }
  g.fillStyle = '#f6f8f3'; g.font = 'italic 800 30px Montserrat, Arial'; g.fillText('MY PERFORMANCE', 70, 1290);
  return new Promise(r => cv.toBlob(r, 'image/png'));
}
let shareData = null;
async function openShare(title, sub, rows, weights = true) {
  const make = w => rows(w);
  const build = async w => {
    const r = make(w), blob = await shareImage(title, sub, r);
    shareData = {blob, text:`${title}\n${sub}\n${r.map(x => x.filter(Boolean).join(': ')).join('\n')}\nMY PERFORMANCE`};
    const url = await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });
    modal('Compartir', `<img class="sharecard" src="${url}" alt="Vista previa de ${esc(title)}"><label class="check"><input type="checkbox" id="shw" ${w?'checked':''}>Incluir pesos</label>
      <div class="row">${Downloads ? btn('Descargar imagen','share-png',{},'pri') : ''}${btn('Copiar texto','share-copy')}</div>`);
    $('#shw').onchange = e => build(e.target.checked);
  };
  await build(weights);
}
function shareWorkout(id) {
  const w = S.workouts.find(x => x.id === id); if (!w) return;
  const when = fdate(w.date,{day:'numeric',month:'long',year:'numeric'});
  if (w.sport) return openShare(w.name, when, () => [['Resultado', cardioText(w)]]);
  openShare(w.name, [when, w.duration ? hm(w.duration) : '', plural(sum(w.exercises.map(e=>setsOf(e).length)),'serie')].filter(Boolean).join(' · '),
    weights => w.exercises.map(e => [exById(e.exId).name, setsOf(e).map(s => weights && s.w > 0 ? `${num(toU(s.w))} ${S.settings.unit} × ${s.r}` : `${s.r} reps`).join('  ·  ')]));
}
function shareRoutine(id) {
  const r = routineById(id); if (!r) return;
  openShare(r.name, plural(r.items.length,'ejercicio'), () => r.items.map(i => [exById(i.exId).name, `${i.sets} × ${i.reps} · descanso ${i.rest} s`]));
}
function profileForm() {
  const p = S.profile;
  formModal('Perfil deportivo', [
    {name:'username',label:'Nombre de usuario',value:p.username},
    ...SPORTS.map((s,i) => ({name:'s'+i,label:s,type:'check',value:p.sports.includes(s)})),
    {name:'goal',label:'Objetivo deportivo',type:'textarea',value:p.goal}], v => {
    if (v.username && !/^[\p{L}\p{N}_.]{3,24}$/u.test(v.username)) { toast('Usuario: 3 a 24 letras, números, punto o guion bajo.'); return false; }
    Object.assign(S.profile, {username:v.username, goal:v.goal, sports:SPORTS.filter((_,i) => v['s'+i])});
    Store.save('profile');
  });
}
