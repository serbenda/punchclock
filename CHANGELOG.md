# Registro de cambios

Los cambios importantes del proyecto. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Sin publicar]

### Añadido
- **Método de trabajo de [project-template](https://github.com/serbenda/project-template):** reglas para agentes, comprobaciones de seguridad (secretos, autoría, análisis estático, dependencias, registro de cambios), modelo de amenazas, riesgos, hoja de ruta y decisiones en `docs/`.
- **Empresa de prueba** con datos ficticios ("Bar La Esquina"), creada con `scripts/demo-company.sql`.
- **Política de seguridad de contenido (CSP)** en la web: solo carga código propio.
- **App instalable** en el móvil y en la tablet (PWA): icono propio, pantalla completa y apertura sin conexión. Los fichajes nunca se guardan en esa copia: siguen en la cola sin conexión de la app.
- **La tablet no se apaga sola** mientras muestra la pantalla de fichar.
- **La tablet ficha sin conexión:** si se cae la red, tras el PIN deja elegir el fichaje y lo guarda en la tablet (nunca el PIN). Al volver la red llega como propuesta de la propia persona, marcada como incidencia técnica, y el encargado la confirma (migración `007_kiosk_offline.sql`).
- **Conservación de los registros:** se guardan los 4 años que pide la ley. Después, cada empresa elige en Administración entre que la app le pregunte antes de borrar o que los borre sola; nunca se guardan más de 10 años. Un **bloqueo legal** (inspección o juicio abiertos, con su motivo) para todo borrado. Cada borrado queda en el registro de accesos y la comprobación de integridad sigue funcionando (migración `009_retention.sql`).
- **Cerrar sesión en todos los dispositivos** desde Ajustes, por si pierdes el móvil o entraste en uno que no es tuyo.
- **Exportaciones de fin de mes:** cada persona descarga sus propios fichajes en CSV; el encargado descarga el resumen para la gestoría (una fila por persona con horas, ausencias y correcciones abiertas) e imprime los resúmenes de todo el equipo de una vez. Todo queda en el registro de accesos (migración `008_export_log.sql`).
- **«Proponer la salida»** en el aviso de turno sin cerrar: abre el mes de esa persona con la corrección preparada.
- **Vigilancia de caídas:** cada 6 horas se comprueba que la web y la base de datos responden, y GitHub avisa por correo si no. De paso, evita que el proyecto gratuito de Supabase se pause.

### Cambiado
- **Las librerías van dentro del repositorio** (`js/vendor/`, con su huella SHA-384) y `package-lock.json` fija cada dependencia. La web ya no descarga código de un CDN.
- **Alta de empresas desde la web:** cualquier negocio crea su empresa y quien la crea queda como encargado. El equipo sigue entrando solo por invitación. Durante la prueba hace falta un **código de invitación**; abrirlo, cerrarlo o exigir código es un ajuste de la base de datos (migración `005_company_signup.sql`).
- **Primeros pasos** en Administración para empresas nuevas.
- Captcha opcional (Cloudflare Turnstile) en el alta.
- **Nueva imagen:** logo del reloj cuyas agujas forman un visto, azul cobalto de marca y colores de semáforo para fichar (verde entrar, ámbar pausa, rojo salir).
- **PIN de 4 a 6 dígitos en la tablet**, con tecla «Aceptar». Antes la tablet solo leía 4 cifras y bloqueaba los PIN más largos.
- **Plantillas legales revisadas:** las bajas cuentan como dato de salud, el prestador de la app figura como encargado del tratamiento, se informa de las transferencias y de lo que aún está pendiente (archivo y borrado a los 4 años).

### Corregido
- **Hora de Madrid en cualquier dispositivo:** los días, horas y meses son siempre los de Madrid, aunque el móvil o el ordenador tenga otra zona horaria.
- **El CSV de fichajes y el resumen mensual cortan el mes igual:** un turno de noche cuenta en el mes en que empezó.
- **La app abre aunque la red vaya lenta:** pasados 4 segundos usa la copia guardada, y guarda todos sus archivos al instalarse.
- **Correcciones:** nadie puede aplicarse una corrección sin el visto bueno de la otra parte reutilizando su identificador, y un encargado no puede proponer correcciones a personas de otra empresa.
- **Salida olvidada:** una jornada abierta hace más de 16 horas ya no impide fichar la entrada siguiente (antes el móvil ofrecía «Entrar» y el servidor lo rechazaba).
- **Doble toque:** dos toques seguidos en el botón de fichar ya no crean dos fichajes.
- **PIN:** además del bloqueo de 15 minutos, 10 fallos desde el último acierto bloquean el PIN hasta que el encargado lo desbloquee.
- **CSV:** una celda que empiece por `=`, `+`, `-` o `@` ya no se ejecuta como fórmula al abrirla en Excel.
- **Modo día y modo noche**, con un botón en la cabecera. Se recuerda en cada dispositivo; si nadie lo elige, sigue el ajuste del móvil.
- **Pantalla de fichar centrada en el estado:** "Trabajando", "En pausa" o "Fuera del trabajo" en grande, desde qué hora y cuánto llevas. Salir es el botón principal y Pausa el secundario. Los fichajes del día se muestran como un ticket de barra.
- **Iniciales de colores** junto a cada nombre en la tablet y en la pantalla de inicio, para encontrarse de un vistazo.

### Cambiado
- Se quita el aviso "Entorno de pruebas conectado a Supabase". El aviso amarillo solo aparece en el modo demo.
- **Prueba en navegador contra un Supabase real** en la integración continua: `supabase start` aplica las migraciones y sirve la función de servidor, y la prueba recorre el alta de cuentas, el fichaje, los representantes y la verificación.
- **Representantes de la plantilla** (proyecto de RD, art. 4.b y 6.2): nuevo perfil que consulta, exporta y verifica todo el registro sin fecha de caducidad, con un apartado de **desacuerdos** de la plantilla. Cada rechazo de un trabajador a una corrección del encargado queda en el registro de accesos como comunicado a los representantes. No ven ausencias, acuses ni el registro de accesos. Migración `004_representatives.sql`.
- **Librerías con versión exacta** (supabase-js 2.118.0 y qrcode-generator 1.4.4), declaradas en un único sitio, [`js/libs.js`](js/libs.js), y script `npm run vendor` para copiarlas dentro del repositorio con su huella SHA-384. Una prueba impide cargar código de un CDN desde cualquier otro archivo.
- **Panel de administración** para encargados: datos del bar, "presencia obligatoria", alta y edición de personas (perfil, contrato y horas), bajas y reactivaciones, borrar o desbloquear PIN.
- **Altas de cuentas por enlace de un solo uso**, generado por una función de servidor (Edge Function). El encargado nunca conoce la contraseña, y la clave maestra de Supabase nunca llega al navegador.
- Pantalla **"Crea tu contraseña"** al abrir un enlace de alta o de nueva contraseña.
- **Tablet del bar:** cada persona toca su nombre y escribe su PIN (cifrado con bcrypt; se bloquea 15 minutos tras 5 fallos).
- **Código QR rotativo** en la tablet (cambia cada 30 s) para fichar desde el móvil, y opción de **presencia obligatoria**.
- **Supabase:** inicio de sesión con correo, hora del servidor, tablas en las que solo se añade, cadena de huellas y seguridad por filas.
- **Doble factor (TOTP)** para encargados, exigido por la base de datos.
- **Acceso de la Inspección bajo demanda**, con fecha de caducidad.
- **Registro de accesos:** inicios de sesión, exportaciones, resúmenes impresos, verificaciones, cambios de acceso y acciones de administración, con el antes y el después.
- **Ausencias** (vacaciones, bajas, permisos, festivos), que no se borran y aparecen en los resúmenes.
- **Acuse de recibo del resumen mensual**, con la huella del resumen exacto que se confirmó.
- **Cola sin conexión:** los fichajes sin internet se envían después como corrección de incidencia técnica.
- **Recordatorios:** correcciones pendientes, jornadas sin salida, fichajes guardados sin conexión y PIN sin crear.
- **Archivo mensual** en un bucket de Cloud Storage con bloqueo de retención de 4 años (Terraform, Workload Identity Federation).
- **Sello de tiempo diario** RFC 3161 del último eslabón de cada cadena de huellas.
- **Integración continua:** pruebas unitarias, de base de datos, en navegador y linter en cada PR.
- **Plantillas en castellano:** protocolo, información a la plantilla y registro de actividades de tratamiento.
- La app se llama *jornada* en castellano y *punchclock* en inglés.

### Cambiado
- La interfaz está dividida en un módulo por pantalla, en `js/views/`.
- Las huellas de la base de datos usan siempre la hora en UTC, para que la verificación no dependa de la zona horaria de la sesión.
- El bloqueo del PIN cuenta los fallos desde el último acierto o desbloqueo.
- Toda la documentación está en castellano.

## [0.1.0] - 2026-11-07

### Añadido
- Prueba de concepto en el navegador: fichar, turnos partidos, cierres pasada la medianoche, horas extra y complementarias, correcciones con desacuerdo, cadena de huellas, exportación CSV, resumen mensual imprimible, avisos e interfaz en castellano e inglés.
- Guía legal y descripción funcional en castellano.
