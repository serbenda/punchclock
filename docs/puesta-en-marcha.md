# Puesta en marcha

Pasos para pasar de la demo a usar **jornada** con Supabase. Van en orden: cada uno depende del anterior.

> El proyecto de pruebas ya existe en Fráncfort (`eu-central-1`), con las migraciones aplicadas y la función de servidor desplegada. Para el bar de verdad, repite estos pasos en una **organización de Supabase a nombre del bar**, en el plan **Pro**.

```mermaid
flowchart TD
    A[1 · Base de datos y función de servidor] --> B[2 · Configurar el inicio de sesión]
    B --> C[3 · Crear el primer encargado<br/>la única vez que se usa Supabase a mano]
    C --> D[4 · Todo lo demás desde el<br/>panel de Administración de la app]
    D --> E[5 · Tablet del bar]
    D --> F[6 · Inspección y representantes]
    D --> G[7 · Archivo y sello de tiempo]
```

## 1. Base de datos y función de servidor

1. Crea el proyecto en una región de la UE (Fráncfort, Irlanda o París), con *Data API* activada y *Automatically expose new tables* **desactivado**.
2. Ejecuta, por orden, los archivos de [`supabase/migrations/`](../supabase/migrations/) en el *SQL Editor*.
3. Despliega la función [`supabase/functions/admin-accounts`](../supabase/functions/admin-accounts/index.ts) (*Edge Functions → Deploy new function*), con **Verify JWT** activado. No hay que configurarle ninguna clave: Supabase se la da.
4. Revisa **Advisors → Security**. Solo deben quedar avisos sobre funciones que la app necesita llamar (cada una comprueba dentro quién la llama) y sobre tablas sin reglas de acceso que nadie debe leer (PIN y secretos).

## 2. Configurar el inicio de sesión

En **Authentication**:

1. **URL Configuration:**
   - **Site URL:** la dirección de la web: `https://jornada.bendi.dev/`.
   - **Redirect URLs:** añade esa misma dirección (y `http://localhost:8000/` si vas a probar en local).

   Sin esto, los enlaces de alta llevan a una página que no existe.
2. **Sign In / Providers:** desactiva **Allow new users to sign up**. Las cuentas solo las crea el encargado.
3. En la configuración de contraseñas, pon una **longitud mínima de 8 caracteres**.

## 3. El primer encargado

Es lo único que se hace a mano en Supabase:

1. En **Authentication → Users → Add user → Create new user**, crea tu usuario con **Auto Confirm User** marcado.
2. En el *SQL Editor*, crea la empresa y enlaza tu usuario como encargado:

```sql
with company as (
  insert into public.companies (name) values ('Álvaro''s Gastrobar') returning id
)
insert into public.workers (company_id, auth_user_id, name, role, schedule, weekly_hours)
select company.id, u.id, 'Tu nombre', 'manager', 'full', 40
from company, auth.users u
where u.email = 'tu-correo@ejemplo.com';
```

3. Entra en la web con ese correo y contraseña. En **Ajustes**, activa la **verificación en dos pasos** y crea tu **PIN**.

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
3. Colócala en una zona interna, no a la vista de los clientes.

## 6. Inspección de Trabajo y representantes

Añade una persona con el perfil **Inspección** y créale cuenta. **No tiene acceso por defecto**: cuando la Inspección lo pida, en **Exportar → Acceso de la Inspección**, pulsa **Dar acceso 7 días** y facilítale el enlace de alta.

Si hay **comité de empresa o delegado de personal**, añade una persona con el perfil **Representante de la plantilla** y créale cuenta. Puede consultar y exportar el registro en cualquier momento y ve los desacuerdos de la plantilla. Si el delegado también trabaja en el bar, usa otro correo (por ejemplo `nombre+delegado@gmail.com`), porque su perfil de trabajador ya tiene uno.

## 7. La web

1. Pon la URL del proyecto y la clave *publishable* en [`js/config.js`](../js/config.js). Las dos son públicas por diseño. **Nunca** la `service_role`.
2. Fusiona la PR a `main` y activa **GitHub Pages** (*Settings → Pages*, rama `main`, carpeta raíz). El dominio `jornada.bendi.dev` ya está en el archivo `CNAME`; marca también **Enforce HTTPS**.
3. Para probar la demo sin Supabase, añade `?demo=1` a la dirección.

## 8. Archivo de 4 años y sello de tiempo

Sigue [archivo.md](archivo.md).

## 9. Papeles

Rellena y revisa con la gestoría las [plantillas](plantillas/): protocolo, información a la plantilla y registro de actividades de tratamiento.
