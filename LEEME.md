# OS PELINHAS · calendario MTB

Aplicación web móvil para temporadas 2026–2035. Este paquete contiene el frontend, el esquema de datos, las reglas de privacidad y las funciones de correo y moderación. El proyecto queda preparado para publicar con GitHub Pages y conectar a Supabase.

## Funciones incluidas

- Registro e inicio de sesión por correo y contraseña. Supabase envía la verificación de correo.
- Calendario anual, semestral, trimestral o mensual, con selector de temporadas 2026–2035, miniaturas de carteles y marcas privadas de disponibilidad.
- Propuestas de carrera con fecha, distancia, desnivel, cartel y enlace de inscripción; las carreras por etapas guardan km y D+ por etapa y muestran los totales. Observaciones visibles a los socios.
- Galería privada del club, filtrable por año y carrera.
- Botones de aprobación/rechazo en el email del administrador, con enlace de un solo uso y confirmación previa. También hay panel de administración.
- Check de asistencia que el socio puede quitar después. El administrador puede corregir la lista de asistentes.
- Ranking UCI Pelinhas anual y solo para carreras terminadas: carretera 1 punto por km, MTB 2 puntos por km y 1 punto por cada 100 m de desnivel positivo.
- Perfil editable con nombre y foto; panel de administración para editar carreras, corregir asistencias y gestionar cuentas de socios.
- Listado de carreras con filtros por texto, fecha, modalidad, distancia, desnivel y disponibilidad de enlace de inscripción. Próximas carreras siguen el mes elegido y abren su ficha completa.
- Instalable como acceso directo/app web en iPhone y Android con el icono del club.
- Vista integrada de la página de inscripción y botón para compartir el enlace por WhatsApp. Si la organización bloquea la vista integrada, se puede abrir aparte.
- Privacidad de disponibilidad aplicada en la base de datos con políticas RLS; cada usuario solo consulta y cambia sus fechas.

## Servicios necesarios

GitHub Pages publica los archivos de la web, pero no almacena de forma segura cuentas o información compartida. Supabase es el servicio de base de datos, autenticación, almacenamiento de carteles y funciones de servidor. Las funciones envían los avisos con la cuenta Gmail del administrador mediante SMTP.

## Puesta en marcha

1. Crea un proyecto en Supabase y ejecuta `supabase/schema.sql` desde **SQL Editor**. Para actualizar el proyecto existente, ejecuta también `supabase/migrations/20261025_calendar_and_members.sql` una sola vez.
2. En Supabase, activa el registro con email y contraseña y la confirmación de correo. En Auth > URL Configuration, añade la URL final de GitHub Pages como Site URL y redirect permitida.
3. En la cuenta Google del administrador, activa la verificación en dos pasos y crea una contraseña de aplicación para la app. Guarda esos datos en **Supabase > Edge Functions > Secrets**, nunca en GitHub ni en el navegador de la app:

   ```text
   GMAIL_USER=lopezsanchez.antonio@gmail.com
   GMAIL_APP_PASSWORD=<contraseña-de-aplicación-de-Google>
   ```

   El remitente y el destinatario administrador son la cuenta indicada. La contraseña de aplicación solo debe vivir en secretos de Supabase. El servidor SMTP es `smtp.gmail.com` por TLS en el puerto 465.
4. Para actualizar un proyecto existente, ejecuta `supabase/migrations/20261130_club_improvements.sql` en Supabase > SQL Editor.
5. Supabase Auth también necesita SMTP personalizado para que las confirmaciones de registro lleguen a todos los socios. En **Authentication > Emails > SMTP Settings**, configura `smtp.gmail.com`, puerto `465`, usuario y contraseña de aplicación Gmail, y el remitente `lopezsanchez.antonio@gmail.com`.
6. Despliega las funciones `notify-race`, `review-race`, `admin-review`, `admin-members` y `support-mail` desde Supabase con el contenido de `supabase/functions/`. Los imports compartidos usan `supabase/functions/_shared/gmail.ts`. `admin-members` debe conservar la verificación JWT activada.
7. Copia el contenido de esta carpeta como raíz de un repositorio público de GitHub. El workflow `.github/workflows/pages.yml` publica solo los archivos de la web.
8. En los secretos de Actions del repositorio crea `SUPABASE_URL` y `SUPABASE_ANON_KEY` (o la clave pública/publishable). Habilita GitHub Pages con origen **GitHub Actions**. El workflow construye `config.js` con esas dos claves públicas.
9. Regístrate en la app con `lopezsanchez.antonio@gmail.com`. Ese email recibe el rol de administrador al crearse la cuenta. Si ya existía en Supabase al ejecutar el SQL, también se habilita en ese momento.
10. Comprueba una cuenta de socio distinta: propone una carrera, revisa la llegada del email al administrador, valida y confirma la publicación y el correo de confirmación.

El botón «Enviar correo de prueba» del panel admin invoca `support-mail`, que envía un correo de diagnóstico a la dirección administradora configurada. No compartas la contraseña de aplicación Gmail ni la clave `service_role`/`secret` en GitHub, en el chat ni en `config.js`. Solo la clave pública anon/publishable debe llegar al navegador; las tablas llevan RLS.

## Detalles prácticos

- Los avisos de carreras se envían desde y hacia `lopezsanchez.antonio@gmail.com` mediante Gmail SMTP.
- Los botones del email muestran una página de confirmación antes de aplicar la decisión. Los tokens son aleatorios, se guardan como hash y caducan en siete días.
- Las fechas no disponibles son privadas incluso si alguien intenta leerlas directamente desde la API.
- Las asistencias confirmadas son visibles a todos los usuarios autenticados y alimentan el Ranking UCI Pelinhas del año seleccionado. Las carreras solo aparecen en calendario y listados cuando el estado es `approved`.
- Los carteles son privados hasta que la carrera se publica y se sirven mediante enlaces firmados temporales.
- Una página externa puede impedir que su web se muestre dentro de un iframe. En ese caso se mantiene el enlace para abrirla en otra pestaña y compartirlo por WhatsApp.

## Archivos

- `index.html`, `app.js`, `app.css`, `config.js`, `logo-club.png`: app web.
- `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`: instalación e icono de la app en pantallas de inicio.
- `supabase/schema.sql`: tablas, políticas privadas, roles de administrador y almacenamiento.
- `supabase/migrations/`: actualizaciones de esquema; ejecuta también `20261130_club_improvements.sql` en el SQL Editor para activar etapas detalladas, observaciones y galería.
- `supabase/functions/`: notificación y revisión por email y panel admin.
- `.github/workflows/pages.yml`: publicación automatizada.
