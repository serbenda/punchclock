# Puesta en marcha

Pasos para pasar de la demo a usar **jornada** con Supabase. Van en orden: cada uno depende del anterior.

> El proyecto de pruebas ya existe en Fráncfort (`eu-central-1`), con las migraciones aplicadas y la función de servidor desplegada. Para el bar de verdad, repite estos pasos en una **organización de Supabase a nombre del bar**, en el plan **Pro**.

```mermaid
flowchart TD
    A[1 · Base de datos y función de servidor] --> B[2 · Inicio de sesión, captcha y correo]
    B --> C[3 · Elegir quién puede crear empresas<br/>y dar los códigos de invitación]
    C --> D[4 · Cada empresa se da de alta sola<br/>y lo demás va en su panel de Administración]
    D --> E[5 · Tablet del bar]
    D --> F[6 · Inspección y representantes]
    D --> G[8 · Vigilancia de caídas<br/>y archivo de 4 años]
```

## 1. Base de datos y función de servidor

1. Crea el proyecto en una región de la UE (Fráncfort, Irlanda o París), con *Data API* activada y *Automatically expose new tables* **desactivado**.
2. Ejecuta, por orden, los archivos de [`supabase/migrations/`](../supabase/migrations/) en el *SQL Editor*.
3. Despliega la función [`supabase/functions/admin-accounts`](../supabase/functions/admin-accounts/index.ts) (*Edge Functions → Deploy new function*), con **Verify JWT** activado. No hay que configurarle ninguna clave: Supabase se la da.
4. Revisa **Advisors → Security**. Solo deben quedar avisos sobre funciones que la app necesita llamar (cada una comprueba dentro quién la llama) y sobre tablas sin reglas de acceso que nadie debe leer (PIN y secretos).

## 2. Configurar el inicio de sesión y el alta de empresas

Cada negocio se da de alta solo desde la web: quien lo crea queda como encargado y después invita a su equipo. Para eso, en **Authentication**:

1. **URL Configuration:**
   - **Site URL:** la dirección de la web: `https://jornada.bendi.dev/`.
   - **Redirect URLs:** añade esa misma dirección (y `http://localhost:8000/` si vas a probar en local).

   Sin esto, los enlaces de los correos llevan a una página que no existe.
2. **Sign In / Providers:**
   - Deja **activado** *Allow new users to sign up*. Una cuenta nueva no ve nada hasta que crea su empresa, y para unirse a una que ya existe hace falta la invitación del encargado.
   - En el proveedor **Email**, deja activado *Confirm email*: nadie crea una empresa sin confirmar su correo.
   - **No** desactives el registro dentro del proveedor Email: eso bloquea también el inicio de sesión con correo.
3. **Contraseñas:** longitud mínima de **8 caracteres**.
4. **Attack Protection → Captcha:** activa **Cloudflare Turnstile** (gratis). Crea el widget en Cloudflare, pega la clave secreta en Supabase y la clave pública (*site key*) en `captchaSiteKey` de [`js/config.js`](../js/config.js).
5. **Emails → SMTP Settings:** pon un servicio de correo propio, por ejemplo [Resend](https://resend.com) o [Brevo](https://www.brevo.com), que tienen plan gratuito. El correo que trae Supabase de serie solo envía unos pocos mensajes por hora y no sirve para dar altas de verdad. El servicio te pedirá añadir unos registros en el DNS de `bendi.dev`.

## 3. Quién puede crear una empresa

Se decide con un ajuste de la base de datos, sin tocar el código. Ejecútalo en el *SQL Editor*:

| Modo | Qué pasa | Cómo activarlo |
| --- | --- | --- |
| **Con código** (el de partida) | Solo crea empresa quien tenga un código que le das tú. Para la prueba piloto | `update public.app_settings set value = 'invite_code' where key = 'signup_mode';` |
| **Abierto** | Cualquiera crea su empresa | `update public.app_settings set value = 'open' where key = 'signup_mode';` |
| **Cerrado** | Nadie puede crear empresas nuevas | `update public.app_settings set value = 'closed' where key = 'signup_mode';` |

Para crear un código (en mayúsculas, mínimo 6 caracteres):

```sql
insert into public.signup_codes (code, note, max_uses, expires_at)
values ('ALVAROS-2026', 'Álvaro''s Gastrobar', 1, now() + interval '30 days');
```

Para ver qué códigos se han usado y qué empresas se han creado:

```sql
select code, note, used, max_uses, expires_at from public.signup_codes order by created_at desc;
select name, created_at from public.companies order by created_at desc;
```

> **Antes de abrirlo a todo el mundo:** al dar servicio a otras empresas pasas a ser su **encargado del tratamiento** ([RGPD, art. 28](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679)). Necesitas un contrato de encargo con cada empresa, condiciones de uso y política de privacidad, y decidir qué pasa con sus registros de 4 años si se da de baja (lo normal: entregarle una exportación completa). Revísalo con la gestoría. Y pasa el proyecto de Supabase al plan **Pro**, porque el gratuito se pausa si no se usa.

### Tu propia empresa

Entra en la web, pulsa **Crear mi empresa**, rellena los datos con tu código y confirma el correo. Al volver, pulsa **Crear empresa y entrar**. Ya eres el encargado. En **Ajustes**, activa la **verificación en dos pasos** y crea tu **PIN**.

## 4. Todo lo demás, desde el panel de Administración

En la pestaña **Administración**:

1. **Datos del bar:** nombre y, si quieres, **presencia obligatoria** (solo se ficha en la tablet o con su QR).
2. **Añadir una persona:** nombre, perfil (trabajador, encargado, representante, Inspección o tablet), contrato y horas semanales.
3. **Crear cuenta:** escribe su correo y pulsa **Generar enlace de alta**. Envíale el enlace por WhatsApp o que escanee el QR. Al abrirlo, crea **su propia contraseña**; tú nunca la conocerás. Después, crea su PIN en **Ajustes**.
4. Si alguien olvida la contraseña: **Enlace para nueva contraseña**. Si olvida el PIN: **Borrar PIN**. Si lo bloquea por equivocarse: **Desbloquear PIN**.
5. Si alguien deja el bar: **Dar de baja**. No puede entrar ni fichar, pero sus registros se conservan 4 años.

Todo queda en el **registro de accesos** (pestaña **Exportar**).

## 5. La tablet del bar

1. En **Administración**, añade una persona con el perfil **Tablet del bar** y créale cuenta (con un correo tuyo, por ejemplo `tu-correo+tablet@gmail.com`).
2. Abre el enlace en la tablet, crea la contraseña y queda en la pantalla de fichar.
3. **Instálala como app**, para que se abra a pantalla completa, sin barra de direcciones:
   - **Android (Chrome):** menú ⋮ → **Instalar aplicación** (o *Añadir a pantalla de inicio*).
   - **iPad (Safari):** botón Compartir → **Añadir a pantalla de inicio**.
4. **Déjala fija en jornada**, para que nadie salga de la app:
   - **Android:** *Ajustes → Seguridad → Fijar aplicaciones* (o *Fijar pantalla*). Abre jornada, pulsa el botón de apps recientes y elige **Fijar**.
   - **iPad:** *Ajustes → Accesibilidad → Acceso guiado*. Abre jornada y pulsa tres veces el botón lateral.
5. Mientras muestra la pantalla de fichar, la tablet **no se apaga sola**. Déjala enchufada.
6. Colócala en una zona interna, no a la vista de los clientes.

Los trabajadores también pueden instalar jornada en su móvil del mismo modo. Si no hay conexión, la app se abre igualmente y los fichajes se envían cuando vuelve.

## 6. Inspección de Trabajo y representantes

Añade una persona con el perfil **Inspección** y créale cuenta. **No tiene acceso por defecto**: cuando la Inspección lo pida, en **Exportar → Acceso de la Inspección**, pulsa **Dar acceso 7 días** y facilítale el enlace de alta.

Si hay **comité de empresa o delegado de personal**, añade una persona con el perfil **Representante de la plantilla** y créale cuenta. Puede consultar y exportar el registro en cualquier momento y ve los desacuerdos de la plantilla. Si el delegado también trabaja en el bar, usa otro correo (por ejemplo `nombre+delegado@gmail.com`), porque su perfil de trabajador ya tiene uno.

## 7. La web

1. Pon la URL del proyecto y la clave *publishable* en [`js/config.js`](../js/config.js). Las dos son públicas por diseño. **Nunca** la `service_role`.
2. Fusiona la PR a `main` y activa **GitHub Pages** (*Settings → Pages*, rama `main`, carpeta raíz). El dominio `jornada.bendi.dev` ya está en el archivo `CNAME`; marca también **Enforce HTTPS**.
3. Para probar la demo sin Supabase, añade `?demo=1` a la dirección.

## 8. Vigilancia de caídas

Cada 6 horas, GitHub comprueba que la web y la base de datos responden ([`uptime.yml`](../.github/workflows/uptime.yml)). Si algo falla, **GitHub te envía un correo**, así te enteras antes de que alguien intente fichar. Esa comprobación también mantiene despierto un proyecto de Supabase gratuito durante la prueba. Para ejecutarla a mano: *Actions → Uptime → Run workflow*.

## 9. Archivo de 4 años y sello de tiempo

Sigue [archivo.md](archivo.md).

## 10. Papeles

Rellena y revisa con la gestoría las [plantillas](plantillas/): protocolo, información a la plantilla y registro de actividades de tratamiento.
