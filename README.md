# MY PERFORMANCE

Web estática: no hay que compilar nada.

## 1. Base de datos (Supabase, plan gratuito)
1. Crea una cuenta en supabase.com y un proyecto nuevo (región de Europa).
2. SQL Editor > New query > pega todo `supabase/schema.sql` > Run. Debe terminar sin errores.
3. Settings > API: copia la *Project URL* y la clave *anon / publishable* en `config.js`.

## 2. Código en GitHub (desde un ordenador)
1. github.com > New repository (puede ser privado) > "uploading an existing file".
2. Arrastra el **contenido** de esta carpeta (index.html debe quedar en la raíz) > Commit changes.

## 3. Publicar en Vercel
1. vercel.com > entra con GitHub > Add New > Project > importa el repositorio.
2. Framework Preset: **Other**. Sin Build Command. Deploy.
3. Obtienes una dirección `https://....vercel.app`. Esa es tu app pública, con HTTPS.

## 4. Ajuste en Supabase
Authentication > URL Configuration > *Site URL*: pon tu dirección de Vercel.
El correo de confirmación gratuito tiene un límite bajo de envíos. Para probar con pocas personas puedes
desactivar "Confirm email" (Authentication > Providers > Email); con ello cualquiera puede registrarse con un correo que no es suyo.

## 5. iPhone
Abre la dirección en **Safari** > Compartir > **Añadir a pantalla de inicio**.
La app de la pantalla de inicio guarda su sesión aparte de Safari: inicia sesión una vez dentro de ella.

## 6. Traer tus entrenamientos actuales
En la app de Claude: Perfil > Copia de seguridad. En la nueva: Perfil > Restaurar una copia.

## Límites
- GPS: solo con la app en pantalla. Con el móvil bloqueado iOS deja de dar la posición.
- Sin notificaciones push; los avisos se ven dentro de la app.
- Fotos corporales y foto de perfil no están disponibles en esta versión.
- Si publicas la app para más personas en la UE, necesitas un aviso de privacidad.
