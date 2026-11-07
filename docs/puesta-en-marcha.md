# Puesta en marcha

Pasos para pasar de la demo a usar **jornada** con Supabase. Están en orden: cada uno depende del anterior.

> El proyecto de pruebas ya existe en Fráncfort (`eu-central-1`) con las migraciones aplicadas. Para el bar de verdad, repite estos pasos en una **organización de Supabase a nombre del bar**, en el plan **Pro**.

## 1. Base de datos

1. Crea el proyecto en una región de la UE (Fráncfort, Irlanda o París) con *Data API* activada y *Automatically expose new tables* **desactivado**.
2. Ejecuta, por orden, los archivos de [`supabase/migrations/`](../supabase/migrations/) en el *SQL Editor*.
3. En **Authentication → Sign In / Providers**, desactiva **Allow new users to sign up**.
4. Comprueba **Advisors → Security**: solo deben quedar avisos sobre funciones que la app necesita llamar, y sobre tablas sin políticas que nadie debe leer (PIN y secretos).

## 2. Empresa y plantilla

En el *SQL Editor*:

```sql
-- La empresa
insert into public.companies (name) values ('Álvaro''s Gastrobar') returning id;

-- Una fila por persona (sustituye <company_id>)
insert into public.workers (company_id, name, role, schedule, weekly_hours) values
  ('<company_id>', 'Nombre', 'manager', 'full', 40),   -- encargado
  ('<company_id>', 'Nombre', 'worker',  'part', 20);   -- tiempo parcial, 20 h

-- La tablet del bar y la cuenta de la Inspección (sin jornada)
insert into public.workers (company_id, name, role) values
  ('<company_id>', 'Tablet del bar', 'kiosk'),
  ('<company_id>', 'Inspección', 'inspector');
```

## 3. Usuarios

1. En **Authentication → Users → Add user → Create new user**, crea un usuario por persona, uno para la tablet y uno para la Inspección. Marca **Auto Confirm User**.
2. Enlaza cada usuario con su ficha:

```sql
update public.workers w set auth_user_id = u.id
from auth.users u
where u.email = 'correo@ejemplo.com' and w.name = 'Nombre';
```

3. Cada persona entra con su correo y contraseña y, en **Ajustes**, crea su **PIN** para la tablet.
4. Los encargados activan la **verificación en dos pasos** en **Ajustes**.

## 4. La tablet del bar

1. Abre la web en la tablet e inicia sesión con el usuario de la tablet. Se queda en la pantalla de fichar.
2. Colócala en una zona interna, no a la vista de los clientes.
3. Opcional: para que **solo** se pueda fichar estando en el bar (tablet o QR), activa:

```sql
update public.companies set require_presence = true where name = 'Álvaro''s Gastrobar';
```

## 5. La web

1. Pon la URL del proyecto y la clave *publishable* en [`js/config.js`](../js/config.js). Las dos son públicas por diseño. **Nunca** la `service_role`.
2. Fusiona la PR a `main` y activa **GitHub Pages** (*Settings → Pages*, rama `main`, carpeta raíz).
3. Para probar la demo sin Supabase, añade `?demo=1` a la dirección.

## 6. Inspección de Trabajo

La cuenta de la Inspección **no tiene acceso por defecto**. Cuando la Inspección lo pida, el encargado entra en **Exportar → Acceso de la Inspección → Dar acceso 7 días** y le facilita el usuario. Cada concesión y cada acceso quedan en el registro.

## 7. Archivo de 4 años y sello de tiempo

Sigue [archivo.md](archivo.md).

## 8. Papeles

Rellena y revisa con la gestoría las [plantillas](plantillas/): protocolo, información a la plantilla y registro de actividades de tratamiento.
