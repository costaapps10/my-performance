// Vercel ejecuta esto al publicar: comprueba la clave contra Supabase, copia la app a dist/ y escribe config.js.
const fs = require('fs');
const stop = msg => { console.error('ERROR: ' + msg); process.exit(1); };
// Quita lo que suele colarse al copiar y pegar: comillas, «NOMBRE=», espacios y caracteres invisibles
const read = name => (process.env[name] || '').replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '')
  .replace(new RegExp('^(export)?' + name + '='), '').replace(/^["'`]+|["'`;,]+$/g, '');

const url = read('SUPABASE_URL').replace(/\/(rest\/v1\/?|auth\/v1\/?)?$/, '');
const key = read('SUPABASE_PUBLISHABLE_KEY');
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) stop('falta SUPABASE_URL o no tiene la forma https://xxxx.supabase.co');
if (!key) stop('falta SUPABASE_PUBLISHABLE_KEY');
// Nunca se publica una clave secreta
let role = '';
try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch (e) {}
if (key.startsWith('sb_secret_') || role === 'service_role') stop('esa es la clave SECRETA. Usa la Publishable key y revoca la secreta si la has expuesto.');
if (/[^A-Za-z0-9_.-]|\.\./.test(key)) stop('la clave contiene puntos suspensivos, asteriscos u otros caracteres: se copió la versión oculta. Usa el botón de copiar de Supabase.');
if (!key.startsWith('sb_publishable_') && role !== 'anon') stop('la clave no parece una Publishable key (sb_publishable_...)');
// La clave publicable es pública; aun así solo se muestra el principio y el final
const hint = key.slice(0, 20) + '…' + key.slice(-4) + ' (' + key.length + ' caracteres)';

(async () => {
  console.log('Proyecto: ' + url);
  console.log('Clave:    ' + hint);
  // Prueba real: Supabase tiene que aceptar esta clave para este proyecto
  let res, detail = '', settings = {};
  try {
    res = await fetch(url + '/auth/v1/settings', {headers:{apikey:key}, signal:AbortSignal.timeout(15000)});
    const text = await res.text();
    try { const d = JSON.parse(text); detail = d.message || d.msg || ''; settings = d; } catch (e) {}
  } catch (e) { stop('no se puede conectar con ' + url + ' (' + (e.cause?.code || e.message) + '). Revisa que la URL sea la de tu proyecto y que no esté pausado.'); }
  if (res.status === 401 || res.status === 403) stop('Supabase rechaza la clave (' + res.status + ' ' + detail + '). No corresponde a este proyecto, está incompleta o se desactivó. Compara el principio y el final de arriba con Supabase > Project Settings > API Keys.');
  if (!res.ok) stop('Supabase respondió ' + res.status + ' ' + detail + '. Comprueba que el proyecto esté activo.');
  console.log('Supabase ha aceptado la clave.');
  // Configuración de registro del proyecto (solo informa)
  if (settings.external) {
    console.log('Registro de cuentas nuevas: ' + (settings.disable_signup || !settings.external.email ? 'DESACTIVADO (Authentication > Sign In / Providers)' : 'permitido'));
    console.log('Confirmación por correo: ' + (settings.mailer_autoconfirm ? 'desactivada, la cuenta entra al momento' : 'ACTIVADA, hay que abrir el enlace del correo'));
  }

  fs.rmSync('dist', {recursive:true, force:true});
  fs.mkdirSync('dist');
  for (const f of ['index.html','styles.css','manifest.webmanifest','sw.js','js','brand']) fs.cpSync(f, 'dist/' + f, {recursive:true});
  const build = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || 'local';
  fs.writeFileSync('dist/config.js', 'window.MP_CONFIG = ' + JSON.stringify({url, key, build}) + ';\n');
  console.log('Listo: dist/ preparado (versión ' + build + ').');
})();
