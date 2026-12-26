'use strict';
// COMMUNITY con cuentas reales. Los permisos los impone la base de datos (supabase/schema.sql)
const Social = {data:null, loading:false, error:'', tab:'muro', open:null};
const enc = encodeURIComponent;
async function socialLoad() {
  if (Social.loading) return;
  Social.loading = true; Social.error = ''; rankReset();
  try {
    const [me, links, posts, groups, challenges, notes] = await Promise.all([
      Cloud.api(`profiles?select=id,username,sports,goal,stats_visibility&id=eq.${Cloud.session.uid}`),
      Cloud.rpc('my_links'), Cloud.rpc('feed'),
      Cloud.api('groups?select=id,name,owner&order=name'), Cloud.api('challenges?select=id,title,metric,starts,ends,target,owner&order=ends.desc'),
      Cloud.rpc('my_notifications')]);
    Social.data = {me:me[0] || null, links, posts, groups, challenges, notes, boards:{}};
    for (const c of challenges) Social.data.boards[c.id] = await Cloud.rpc('challenge_board', {c:c.id});
    if (Social.data.me) await syncMine();
  } catch (e) { console.error(e); Social.error = e.message; }
  Social.loading = false; render();
}
const friends = () => (Social.data?.links || []).filter(l => l.status === 'accepted');
function score(c) {
  const list = live().filter(w => w.date >= c.starts && w.date <= c.ends);
  return c.metric === 'km' ? Math.round(sum(list.map(w => w.km || 0))*100)/100 : c.metric === 'days' ? new Set(list.map(w => w.date)).size : list.length;
}
// Sube mi resumen (solo lo ven amigos si lo permito) y mi puntuación en los retos aceptados
async function syncMine() {
  const d = Social.data, mine = d.me;
  const stats = {workouts:live().filter(w => !w.sport).length, km:Math.round(sum(runs().map(w => w.km))*10)/10, streak:weekStreak(), records:events().filter(e => e.type === 'pr').length};
  await Cloud.api(`profiles?id=eq.${mine.id}`, {method:'PATCH', body:{stats}, headers:{Prefer:'return=minimal'}});
  for (const c of d.challenges) {
    const row = d.boards[c.id].find(r => r.user_id === mine.id);
    if (row?.accepted && Number(row.score) !== score(c)) { await Cloud.api(`challenge_members?challenge_id=eq.${c.id}&user_id=eq.${mine.id}`, {method:'PATCH', body:{score:score(c)}, headers:{Prefer:'return=minimal'}}); row.score = score(c); }
  }
}
async function act(fn, ok) {
  try { await fn(); if (ok) toast(ok); await socialLoad(); }
  catch (e) { console.error(e); toast(e.code === '23505' ? 'Ya existe.' : 'No se pudo: '+e.message); }
}
const post = (table, body) => Cloud.api(table, {method:'POST', body, headers:{Prefer:'return=minimal'}});

function profileSetup(me) {
  formModal(me ? 'Perfil público' : 'Crea tu usuario', [
    {name:'username',label:'Nombre de usuario',required:true,value:me?.username || S.profile.username},
    {name:'goal',label:'Objetivo deportivo',type:'textarea',value:me?.goal ?? S.profile.goal},
    {name:'visible',label:'Mis amigos pueden ver mis estadísticas',type:'check',value:me?.stats_visibility === 'friends'}], v => {
    const username = v.username.toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(username)) { toast('3 a 24 caracteres: letras sin tilde, números, punto o guion bajo.'); return false; }
    const body = {username, goal:v.goal, sports:S.profile.sports, stats_visibility:v.visible ? 'friends' : 'private'};
    act(() => me ? Cloud.api(`profiles?id=eq.${me.id}`, {method:'PATCH', body, headers:{Prefer:'return=minimal'}}) : post('profiles', {id:Cloud.session.uid, ...body}), 'Perfil guardado.');
  });
}
async function photoData(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 800/Math.max(img.width, img.height)), cv = document.createElement('canvas');
  cv.width = img.width*k; cv.height = img.height*k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', .72); // al redibujar se elimina la ubicación de la foto
}
// Nada se publica sin pasar por este formulario
function publishForm(kind, id) {
  if (!Social.data?.me) { toast('Primero crea tu usuario en Community.'); return nav('community'); }
  const w = kind === 'workout' ? S.workouts.find(x => x.id === id) : null, r = kind === 'routine' ? routineById(id) : null;
  if (!w && !r) return;
  const run = w?.sport, record = w && (run ? [1,5,10,20].some(d => bestFor(d)?.w.id === w.id) && runs().length > 1 : events().some(e => e.wid === w.id && e.type === 'pr'));
  modal('Publicar', `<form id="pub"><label>Mensaje<textarea name="text" maxlength="400">${esc(run ? `He hecho ${kmTxt(w.km)}${record ? '. ¡Nuevo récord personal!' : ''}` : w ? `${w.name}${record ? '. ¡Nuevo récord personal!' : ''}` : `Os comparto mi rutina ${r.name}`)}</textarea></label>
    <label>Quién lo ve<select name="to">${opts([['','Mis amigos'],...Social.data.groups.map(g => [g.id, 'Solo el grupo '+g.name])])}</select></label>
    ${w && !run ? '<label class="check"><input type="checkbox" name="weights">Mostrar pesos</label>' : ''}
    ${w?.points?.length ? '<label class="check"><input type="checkbox" name="map">Incluir mapa (se recortan 200 m al inicio y al final)</label>' : ''}
    ${w ? '<label>Foto (opcional)<input type="file" name="photo" accept="image/*"></label>' : ''}
    <button class="pri big" style="margin-top:12px">Publicar</button></form>`);
  $('#pub').onsubmit = async ev => {
    ev.preventDefault(); const f = ev.target.elements;
    const data = {text:f.text.value.trim(), title:w ? w.name : r.name};
    if (w) Object.assign(data, {date:w.date, duration:w.duration});
    if (run) { Object.assign(data, {sport:w.sport, km:w.km, elevUp:w.elevUp ?? null}); if (f.map?.checked) data.route = thin(trimRoute(routeOf(w)), 400).map(([a,b]) => ({a,b})); }
    else if (w) data.lines = w.exercises.map(e => { const x = exById(e.exId); return [`${x.name} · ${x.muscle} · ${x.machine}`, setsOf(e).map(s => f.weights.checked && s.w > 0 ? `${num(toU(s.w))} ${S.settings.unit} × ${s.r}` : `${s.r} reps`).join(' · ')]; });
    else { data.routine = {name:r.name, items:r.items, exercises:r.items.map(i => exById(i.exId))}; data.lines = r.items.map(i => [exById(i.exId).name, `${i.sets} × ${i.reps}`]); }
    try { if (f.photo?.files[0]) data.photo = await photoData(f.photo.files[0]); } catch (e) { return toast('No se pudo leer la foto.'); }
    closeModal();
    act(() => post('posts', {kind:w ? 'workout' : 'routine', data, group_id:f.to.value || null}), 'Publicado.');
  };
}
function importRoutine(postId) {
  const p = Social.data.posts.find(x => x.id === postId), r = p?.data.routine; if (!r) return;
  const ids = {};
  r.exercises.forEach(e => {
    if (LIBRARY.some(x => x.id === e.id)) return;
    const copy = {id:'c'+uid(), name:String(e.name), muscle:MUSCLES.includes(e.muscle) ? e.muscle : 'Pecho', machine:String(e.machine || ''), step:Number(e.step) || 0, desc:String(e.desc || '')};
    ids[e.id] = copy.id; S.library.custom.push(copy);
  });
  S.plan.routines.push({id:'r'+uid(), name:`${r.name} (de @${p.username})`, author:p.username, items:r.items.map(i => ({exId:ids[i.exId] || String(i.exId), sets:Number(i.sets) || 3, reps:Number(i.reps) || 12, rest:Number(i.rest) || 90}))});
  Store.save('library'); Store.save('plan'); toast('Rutina copiada a tus rutinas. Puedes cambiarla sin tocar la original.');
}
function postCard(p, me) {
  const d = p.data || {}, photo = String(d.photo || '').startsWith('data:image/jpeg;base64,') ? d.photo : '';
  return `<article class="card"><div class="row between"><div><b>@${esc(p.username)}</b><div class="small mut">${new Date(p.created_at).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}${p.group_name ? ' · '+esc(p.group_name) : ''}</div></div>${p.author === me ? btn('Eliminar','s-del',{id:p.id},'sm danger') : btn('Bloquear','s-block',{id:p.author},'sm')}</div>
  <p>${esc(d.text)}</p>${d.sport ? `<p><b>${cardioText({sport:d.sport === 'cycling' ? 'cycling' : 'running', km:Number(d.km), duration:Number(d.duration)})}</b>${d.elevUp != null ? ` · +${Number(d.elevUp)} m` : ''} · ${esc(d.date)}</p>` : d.date ? `<p class="small mut">${esc(d.title)} · ${esc(d.date)} · ${hm(Number(d.duration))}</p>` : ''}
  ${Array.isArray(d.route) ? routeMap(d.route.map(x => [Number(x.a), Number(x.b)])) : ''}${photo ? `<img class="photo" src="${esc(photo)}" alt="Foto de la actividad">` : ''}
  ${Array.isArray(d.lines) ? `<div class="list">${d.lines.map(([a,b]) => `<div class="item"><div>${esc(a)}<div class="small mut">${esc(b)}</div></div></div>`).join('')}</div>` : ''}
  <div class="row">${btn(`${p.liked ? '♥' : '♡'} ${Number(p.likes)}`,'s-like',{id:p.id},p.liked ? 'pri sm' : 'sm')}${btn(`Comentarios ${p.comments.length}`,'s-open',{id:p.id},'sm')}${p.author !== me ? btn('Felicitar','s-congrats',{id:p.id},'sm') : ''}${d.routine && p.author !== me ? btn('Importar rutina','s-import',{id:p.id},'sm') : ''}</div>
  ${Social.open === p.id ? `${p.comments.map(c => `<div class="row between small"><span><b>@${esc(c.username)}</b> ${esc(c.body)}</span>${c.author === me || p.author === me ? btn('Borrar','s-uncomment',{id:c.id},'x') : ''}</div>`).join('')}<form class="row comment" data-post="${esc(p.id)}"><input name="body" maxlength="500" placeholder="Escribe un comentario" required style="flex:1;width:auto"><button class="pri sm">Enviar</button></form>` : ''}</article>`;
}
const NOTE_TEXT = {request:'te ha enviado una solicitud', accept:'ha aceptado tu solicitud', like:'le ha dado me gusta a tu publicación', comment:'ha comentado tu publicación', challenge:'te ha invitado a un reto', group:'te ha añadido a un grupo'};
function socialView() {
  if (!Social.data) {
    if (!Social.loading && !Social.error) socialLoad();
    return `<div class="head"><h1>Community</h1></div>${Social.error ? card('No se pudo cargar', `<p class="mut">${esc(Social.error)}</p>${btn('Reintentar','s-reload',{},'pri')}`) : '<p class="mut">Cargando…</p>'}`;
  }
  const d = Social.data, me = d.me?.id;
  if (!d.me) return `<div class="head"><h1>Community</h1></div>${card('Únete', `<p class="mut">Elige un nombre de usuario para que tus amigos te encuentren. Nada se publica solo.</p>${btn('Crear mi usuario','s-profile',{},'pri')}`, 'hero')}`;
  const person = (l, actions) => `<div class="item"><div><b>@${esc(l.username)}</b>${l.stats ? `<div class="small mut">${Number(l.stats.workouts)} entrenos · ${num(Number(l.stats.km))} km · ${Number(l.stats.records)} récords · racha ${Number(l.stats.streak)}</div>` : ''}</div><div class="row">${actions}</div></div>`;
  const tabs = [['muro','Muro'],['ranking','Ranking'],['amigos','Amigos'],['retos','Retos'],['grupos','Grupos'],['avisos','Avisos']];
  let body = '';
  if (Social.tab === 'muro') {
    const mine = live().slice(-5).reverse();
    body = `${card('Publicar', `<div class="list">${mine.map(w => `<div class="item"><div>${esc(w.name)}<div class="small mut">${fdate(w.date)}</div></div><div class="row">${btn('Publicar','s-publish',{id:w.id},'pri sm')}${btn('Imagen','share',{id:w.id},'sm')}</div></div>`).join('') || empty('Guarda una actividad para publicarla.')}</div>${S.plan.routines.length ? `<div class="row"><select id="shr" style="flex:1;width:auto" aria-label="Rutina">${opts(S.plan.routines.map(r=>[r.id,r.name]))}</select>${btn('Publicar rutina','s-routine',{},'sm')}</div>` : ''}`)}${d.posts.map(p => postCard(p, me)).join('') || card('', empty('El muro está vacío. Añade amigos o publica algo.'))}`;
  } else if (Social.tab === 'amigos') {
    const inc = d.links.filter(l => l.status === 'pending' && l.incoming), out = d.links.filter(l => l.status === 'pending' && !l.incoming);
    body = card('Buscar usuario', `<form class="row" id="find"><input name="name" placeholder="Nombre de usuario exacto" required style="flex:1;width:auto"><button class="pri sm">Enviar solicitud</button></form>${btn('Copiar enlace de invitación','s-invite',{},'sm')}`)
      + (inc.length ? card('Solicitudes recibidas', inc.map(l => person(l, btn('Aceptar','s-accept',{id:l.id},'pri sm') + btn('Rechazar','s-unfriend',{id:l.id},'sm'))).join('')) : '')
      + card('Mis amigos', friends().map(l => person(l, btn('Eliminar','s-unfriend',{id:l.id},'sm') + btn('Bloquear','s-block',{id:l.id},'sm danger'))).join('') || empty('Todavía no tienes amigos añadidos.'))
      + (out.length ? card('Enviadas', out.map(l => person(l, btn('Cancelar','s-unfriend',{id:l.id},'sm'))).join('')) : '')
      + card('Privacidad', `<p class="small mut">@${esc(d.me.username)} · estadísticas ${d.me.stats_visibility === 'friends' ? 'visibles para amigos' : 'ocultas'}.</p><div class="row">${btn('Editar perfil','s-profile',{},'sm')}${btn('Ver bloqueados','s-blocked',{},'sm')}</div>`);
  } else if (Social.tab === 'ranking') {
    body = rankView();
  } else if (Social.tab === 'retos') {
    const M = {days:'días activos', workouts:'entrenamientos', km:'km'};
    body = btn('Crear reto','s-challenge',{},'pri') + (d.challenges.map(c => {
      const board = d.boards[c.id] || [], mine = board.find(r => r.user_id === me);
      return card(esc(c.title), `<p class="small mut">${fdate(c.starts)} – ${fdate(c.ends)} · meta ${num(Number(c.target))} ${M[c.metric]}</p>${board.map((r,i) => `<div><div class="row between small"><span>${i+1}. @${esc(r.username)}${r.accepted ? '' : ' (invitado)'}</span><span>${num(Number(r.score))}</span></div>${progressBar(Math.min(100, Math.round(r.score/c.target*100)))}</div>`).join('')}
        <div class="row">${mine && !mine.accepted ? btn('Participar','s-join',{id:c.id},'pri sm') : ''}${c.owner === me ? btn('Invitar amigo','s-add',{id:c.id,t:'challenge'},'sm') + btn('Eliminar','s-drop',{id:c.id,t:'challenges'},'sm danger') : btn('Salir','s-leave',{id:c.id,t:'challenge'},'sm')}</div>`);
    }).join('') || card('', empty('Sin retos activos.')));
  } else if (Social.tab === 'grupos') {
    body = btn('Crear grupo privado','s-group',{},'pri') + (d.groups.map(g => card(esc(g.name), `<p class="small mut">Publica desde el muro eligiendo este grupo.</p><div class="row">${g.owner === me ? btn('Añadir amigo','s-add',{id:g.id,t:'group'},'sm') + btn('Eliminar grupo','s-drop',{id:g.id,t:'groups'},'sm danger') : btn('Salir','s-leave',{id:g.id,t:'group'},'sm')}</div>`)).join('') || card('', empty('Sin grupos.')));
  } else {
    const on = d.notes.filter(n => !(S.settings.muted || []).includes(n.kind));
    body = card('Avisos', `<div class="list">${on.map(n => `<div class="item"><div>@${esc(n.username)} ${NOTE_TEXT[n.kind] || ''}<div class="small mut">${new Date(n.created_at).toLocaleDateString('es-ES')}</div></div></div>`).join('') || empty('Sin avisos.')}</div>`)
      + card('Qué quiero recibir', Object.entries(NOTE_TEXT).map(([k,t]) => `<label class="check"><input type="checkbox" data-mute="${k}" ${(S.settings.muted || []).includes(k) ? '' : 'checked'}>Alguien ${t}</label>`).join(''));
  }
  return `<div class="head"><h1>Community</h1>${btn('Actualizar','s-reload',{},'sm')}</div><div class="row tabs">${tabs.map(([k,l]) => btn(l,'s-tab',{v:k},Social.tab === k ? 'pri sm' : 'sm')).join('')}</div>${body}`;
}
const pick = (title, fn) => formModal(title, [{name:'who',label:'Amigo',type:'select',options:friends().map(f => [f.id,f.username])}], v => { if (!v.who) { toast('Primero añade amigos.'); return false; } fn(v.who); });
const del = path => Cloud.api(path, {method:'DELETE'});
const SOCIAL_ACTIONS = {
  's-tab':d => { if (d.v === 'ranking') rankStale(); Social.tab = d.v; render(); }, 's-reload':() => socialLoad(), 's-profile':() => profileSetup(Social.data?.me),
  's-publish':d => publishForm('workout', d.id), 's-routine':() => publishForm('routine', $('#shr').value), 's-import':d => importRoutine(d.id),
  's-open':d => { Social.open = Social.open === d.id ? null : d.id; render(); },
  's-like':d => act(() => Social.data.posts.find(p => p.id === d.id).liked ? del(`likes?post_id=eq.${d.id}&user_id=eq.${Social.data.me.id}`) : post('likes', {post_id:d.id})),
  's-congrats':d => act(() => post('comments', {post_id:d.id, body:'¡Enhorabuena! 💪'}), 'Felicitación enviada.'),
  's-uncomment':d => act(() => del('comments?id=eq.'+d.id)),
  's-del':d => confirmBox('Eliminar publicación', 'Se borran también sus comentarios.', 'Eliminar', () => act(() => del('posts?id=eq.'+d.id))),
  's-accept':d => act(() => Cloud.api(`friendships?requester=eq.${d.id}&addressee=eq.${Social.data.me.id}`, {method:'PATCH', body:{status:'accepted'}, headers:{Prefer:'return=minimal'}}), 'Ya sois amigos.'),
  's-unfriend':d => act(() => Cloud.rpc('remove_friend', {other:d.id})),
  's-block':d => confirmBox('Bloquear usuario', 'No podrá verte, escribirte ni enviarte solicitudes.', 'Bloquear', () => act(async () => { await Cloud.rpc('remove_friend', {other:d.id}); await post('blocks', {blocker:Social.data.me.id, blocked:d.id}); }, 'Usuario bloqueado.')),
  's-blocked':async () => { const l = await Cloud.rpc('my_blocks'); modal('Bloqueados', l.map(u => `<div class="item"><div>@${esc(u.username)}</div>${btn('Desbloquear','s-unblock',{id:u.id},'sm')}</div>`).join('') || empty('No has bloqueado a nadie.')); },
  's-unblock':d => { closeModal(); act(() => del(`blocks?blocked=eq.${d.id}`), 'Desbloqueado.'); },
  's-invite':async () => { const link = `${location.origin}${location.pathname}?amigo=${enc(Social.data.me.username)}`; try { await navigator.clipboard.writeText(link); toast('Enlace copiado.'); } catch (e) { modal('Tu enlace', `<input readonly value="${esc(link)}">`); } },
  's-group':() => formModal('Nuevo grupo', [{name:'name',label:'Nombre',required:true}], v => { act(() => Cloud.rpc('create_group', {group_name:v.name}), 'Grupo creado.'); }),
  's-challenge':() => formModal('Nuevo reto', [{name:'title',label:'Nombre del reto',required:true},{name:'metric',label:'Se cuenta',type:'select',options:[['days','Días activos'],['workouts','Entrenamientos'],['km','Kilómetros']]},{name:'target',label:'Meta',type:'number',min:1,required:true,value:12},{name:'starts',label:'Empieza',type:'date',required:true,value:today()},{name:'ends',label:'Termina',type:'date',required:true,value:addDays(today(),29)}], v => {
    if (v.ends < v.starts) { toast('La fecha final es anterior a la inicial.'); return false; }
    act(() => Cloud.rpc('create_challenge', {p_title:v.title, p_metric:v.metric, p_starts:v.starts, p_ends:v.ends, p_target:v.target}), 'Reto creado.');
  }),
  's-add':d => pick(d.t === 'group' ? 'Añadir al grupo' : 'Invitar al reto', who => act(() => post(d.t+'_members', d.t === 'group' ? {group_id:d.id, user_id:who} : {challenge_id:d.id, user_id:who}), 'Hecho.')),
  's-join':d => act(() => Cloud.api(`challenge_members?challenge_id=eq.${d.id}&user_id=eq.${Social.data.me.id}`, {method:'PATCH', body:{accepted:true}, headers:{Prefer:'return=minimal'}})),
  's-leave':d => act(() => del(`${d.t}_members?${d.t}_id=eq.${d.id}&user_id=eq.${Social.data.me.id}`)),
  's-drop':d => confirmBox('Eliminar', 'No se puede deshacer.', 'Eliminar', () => act(() => del(`${d.t}?id=eq.${d.id}`)))
};
async function sendRequest(name) {
  const [u] = await Cloud.rpc('find_user', {name});
  if (!u) throw new Error('no existe ese usuario');
  if (u.id === Cloud.session.uid) throw new Error('ese eres tú');
  if (Social.data.links.some(l => l.id === u.id)) throw new Error('ya tienes una solicitud o amistad con esa persona');
  await post('friendships', {requester:Cloud.session.uid, addressee:u.id});
}
addEventListener('submit', ev => {
  const f = ev.target;
  if (f.id === 'find') { ev.preventDefault(); act(() => sendRequest(f.elements.name.value.trim()), 'Solicitud enviada.'); }
  if (f.classList.contains('comment')) { ev.preventDefault(); act(() => post('comments', {post_id:f.dataset.post, body:f.elements.body.value.trim()})); }
});
addEventListener('change', ev => {
  const k = ev.target.dataset.mute; if (!k) return;
  const m = new Set(S.settings.muted || []); ev.target.checked ? m.delete(k) : m.add(k);
  S.settings.muted = [...m]; Store.save('settings');
});

// Pantalla de registro e inicio de sesión de la versión publicada
// Mensaje de acceso: explicación en español y, debajo, la respuesta literal de Supabase
const AUTH_ERRORS = {
  invalid_credentials:'Correo o contraseña incorrectos. Si aún no tienes cuenta, pulsa «Crear cuenta».',
  email_not_confirmed:'Tu cuenta existe, pero falta confirmar el correo.',
  user_already_exists:'Ese correo ya tiene cuenta: pulsa «Entrar».',
  email_exists:'Ese correo ya tiene cuenta: pulsa «Entrar».',
  weak_password:'La contraseña es demasiado débil. Usa una más larga, con letras y números.',
  email_address_invalid:'Supabase no acepta esa dirección de correo.',
  email_address_not_authorized:'El servicio de correo de prueba de Supabase solo envía a los miembros de tu proyecto. Configura un SMTP propio o desactiva la confirmación por correo.',
  over_email_send_rate_limit:'Supabase ha llegado al límite de correos. Espera una hora antes de volver a intentarlo.',
  over_request_rate_limit:'Demasiados intentos seguidos. Espera unos minutos.',
  signup_disabled:'El registro de cuentas nuevas está desactivado en Supabase.',
  email_provider_disabled:'El registro con correo está desactivado en Supabase.'
};
function authError(e) {
  if (e instanceof TypeError) return 'No se puede conectar con Supabase. Revisa tu conexión y la URL. (' + e.message + ')';
  const text = AUTH_ERRORS[e.code] || (e.status === 401 ? 'Supabase ha rechazado la clave de la app.' : /sending .*email/i.test(e.message) ? 'Supabase no ha podido enviar el correo de confirmación.' : 'No se ha podido completar.');
  return `${text}\nSupabase: ${e.message} (${e.status || 'sin estado'}${e.code && e.code !== e.status ? ', ' + e.code : ''}) · versión ${Cloud.cfg.build || 'local'}`;
}
// Vuelta desde el enlace del correo de confirmación
function authReturn() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('access_token') && !p.has('error_description')) return authScreen();
  history.replaceState(null, '', location.pathname); route = 'inicio';
  p.has('access_token') ? authScreen('Correo confirmado. Escribe tus datos y pulsa «Entrar».', {ok:true})
    : authScreen('El enlace del correo no es válido o ha caducado: ' + p.get('error_description'));
}
function authScreen(msg = '', {ok = false, email = '', resend = false} = {}) {
  document.body.dataset.route = 'bienvenida';
  $('#app').innerHTML = `<main class="welcome"><img src="brand/logo-oscuro.svg" alt="My Performance"><p class="slogan">TU OBJETIVO. TU PROGRESO.<br><span class="acc">TU MEJOR VERSIÓN.</span></p>
  <form id="auth" class="card" style="width:min(360px,100%);text-align:left"><label>Correo<input type="email" name="email" autocomplete="email" autocapitalize="none" value="${esc(email)}" required></label><label>Contraseña (mínimo 8)<input type="password" name="password" minlength="8" autocomplete="current-password" required></label>
  <p class="small ${ok ? 'acc' : 'warn'}" role="alert" style="white-space:pre-line;overflow-wrap:anywhere">${esc(msg)}</p>${resend ? '<button type="button" class="sm" id="resend">Reenviar correo de confirmación</button>' : ''}<button class="pri big" name="in">Entrar</button><button type="button" class="big" name="up">Crear cuenta</button></form></main>`;
  const form = $('#auth'), f = form.elements;
  // Cada botón tiene su propia acción: no depende de cuál «envió» el formulario (falla en algunos iPhone)
  const run = async (isNew) => {
    if (!form.reportValidity()) return;
    const mail = f.email.value.trim(), password = f.password.value;
    const buttons = form.querySelectorAll('button'), note = form.querySelector('[role=alert]');
    buttons.forEach(b => b.disabled = true);
    note.className = 'small mut'; note.textContent = isNew ? 'Creando cuenta…' : 'Entrando…';
    try {
      if (isNew) {
        const result = await Cloud.signUp(mail, password);
        if (result === 'confirmar') return authScreen(`Cuenta creada. Hemos enviado un correo a ${mail}: abre el enlace para confirmarla y después pulsa «Entrar». Mira también en spam.`, {ok:true, email:mail, resend:true});
        if (result === 'existe') return authScreen('Ese correo ya tiene cuenta: pulsa «Entrar».', {email:mail});
        toast('Cuenta creada.');
      } else await Cloud.signIn(mail, password);
    } catch (e) { return authScreen(authError(e), {email:mail, resend:e.code === 'email_not_confirmed'}); }
    UI.started = true;
    try { await boot(); } catch (e) { console.error(e); toast('Has entrado, pero no se han podido cargar los datos: ' + e.message); }
  };
  form.onsubmit = ev => { ev.preventDefault(); run(false); };
  f.up.onclick = () => run(true);
  if (resend) $('#resend').onclick = async () => {
    const mail = f.email.value.trim();
    try { await Cloud.resend(mail); authScreen('Correo reenviado a ' + mail + '.', {ok:true, email:mail}); }
    catch (e) { authScreen(authError(e), {email:mail, resend:true}); }
  };
}
