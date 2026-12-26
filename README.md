# MY PERFORMANCE

Web estática sin librerías. Vercel solo copia los archivos y genera `config.js` con tus variables.

## 1. Base de datos (Supabase)
1. Abre tu proyecto (`yxgyopnciyhxqozpykef`) > **SQL Editor** > New query.
2. Pega **todo** `supabase/schema.sql` > **Run**. Debe decir "Success". Si falla, no se crea nada.
   Si dice *Ya existe una tabla "profiles"* (por ejemplo, ejecutaste un SQL anterior), no borres nada: pide el SQL de actualización.
3. **Project Settings > API Keys**: copia la **Publishable key** (`sb_publishable_...`). La *Secret key* no se usa nunca.

## 2. GitHub (desde un ordenador)
1. Descomprime el zip. Activa "ver archivos ocultos" para incluir `.gitignore` y `.env.example` (no son imprescindibles).
2. github.com > **New repository** > `my-performance` (privado) > Create.
3. **uploading an existing file** > arrastra el contenido de la carpeta (index.html y vercel.json en la raíz) > **Commit changes**.

Si ya tienes el repositorio: **Add file > Upload files**, arrastra todo encima y confirma.

## 3. Vercel
1. vercel.com > entra con GitHub > **Add New > Project** > Import `my-performance`.
2. Framework Preset: **Other**. No cambies Build ni Output (los fija `vercel.json`).
3. **Environment Variables**, añade las dos (Production y Preview):
   - `SUPABASE_URL` = `https://yxgyopnciyhxqozpykef.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY` = tu clave `sb_publishable_...`
4. **Deploy**. Durante la compilación se pregunta a Supabase si acepta la clave. Si falta una variable o la rechaza, la publicación se detiene y el registro dice por qué (la versión anterior sigue en línea).
5. Si cambias una variable más adelante: Deployments > **Redeploy**.

## 4. Direcciones permitidas en Supabase
**Authentication > URL Configuration**: *Site URL* = tu dirección `https://....vercel.app`; añádela también en *Redirect URLs*.

## Comprobar que funciona
1. Abre tu dirección > **Crear cuenta** > confirma el correo > **Entrar**.
2. **Perfil > Probar conexión**: debe decir "Conexión correcta".
3. Crea un ejercicio y en Supabase > **Table Editor > exercises** debe aparecer una fila.
4. Entra con la misma cuenta desde otro dispositivo: deben verse tus datos.

## 5. iPhone
Abre la dirección en **Safari** > Compartir > **Añadir a pantalla de inicio**.
La app de la pantalla de inicio guarda su sesión aparte de Safari: inicia sesión una vez dentro de ella.

## 6. Traer tus entrenamientos actuales
En la app de Claude: Perfil > Copia de seguridad. En la nueva: Perfil > Restaurar una copia.
Se unen con lo que ya haya en la cuenta, sin borrar ni duplicar. Las fotos no van en la copia.
Si esta misma web guardó datos en el navegador antes de tener cuenta, se ofrece subirlos al entrar.

## Límites
- GPS: solo con la app en pantalla. Con el móvil bloqueado iOS deja de dar la posición.
- Sin notificaciones push; los avisos se ven dentro de la app.
- Fotos corporales y foto de perfil no están disponibles en esta versión.
- Si publicas la app para más personas en la UE, necesitas un aviso de privacidad.

## MY PERFORMANCE 2.0 · Fase 1 (puntos, ranking, insignias)
- Puntos e insignias funcionan sin tocar la base de datos.
- Regla única (app y SQL): por día, 10 por gimnasio, 20 más si una sesión tiene 3 series hechas con repeticiones, y 20 por correr o pedalear 1 km o más. Sin papelera, fechas futuras ni otros deportes; el día es el de España.
- El ranking entre amigos necesita `supabase/migrations/002_puntos_ranking.sql` (revísalo antes de ejecutarlo).
