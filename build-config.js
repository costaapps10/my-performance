// Vercel ejecuta esto al publicar: copia la app a dist/ y escribe config.js con las variables de entorno.
const fs = require('fs');
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/(rest\/v1\/?)?$/, '');
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const stop = msg => { console.error('ERROR: ' + msg); process.exit(1); };
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) stop('falta SUPABASE_URL o no tiene la forma https://xxxx.supabase.co');
if (!key) stop('falta SUPABASE_PUBLISHABLE_KEY');
// Nunca se publica una clave secreta
let role = '';
try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch (e) {}
if (key.startsWith('sb_secret_') || role === 'service_role') stop('esa es la clave SECRETA. Usa la Publishable key y revoca la secreta si la has expuesto.');
if (!key.startsWith('sb_publishable_') && role !== 'anon') stop('la clave no parece una Publishable key (sb_publishable_...)');
fs.rmSync('dist', {recursive:true, force:true});
fs.mkdirSync('dist');
for (const f of ['index.html','styles.css','manifest.webmanifest','sw.js','js','brand']) fs.cpSync(f, 'dist/' + f, {recursive:true});
fs.writeFileSync('dist/config.js', 'window.MP_CONFIG = ' + JSON.stringify({url, key}) + ';\n');
console.log('Listo: dist/ preparado para ' + url);
