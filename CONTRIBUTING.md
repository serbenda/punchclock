# Cómo contribuir

## Flujo de trabajo

1. Trabaja en la rama `development`, nunca directamente en `main`.
2. Abre una PR de `development` a `main`. El responsable la revisa y la fusiona.
3. Cada PR tiene que pasar la integración continua: pruebas unitarias, reglas de la base de datos, pruebas en navegador y linter.

## Normas

- **Código, comentarios y mensajes de commit en inglés. Documentación en castellano** (`docs/`, README y demás `.md`). La interfaz, en los dos idiomas: cada texto nuevo va en `js/i18n.js` en castellano **y** en inglés.
- Sin paso de compilación ni dependencias en tiempo de ejecución: módulos de JavaScript que funcionan tal cual en GitHub Pages.
- Las reglas de negocio viven en la base de datos (`supabase/migrations/`). El navegador solo muestra y pide; nunca confíes en él para hacer cumplir una regla.
- Cada cambio en la base de datos es una **migración nueva numerada**. No se edita una migración que ya se haya aplicado.
- Los registros solo se añaden. Un cambio sobre un registro es un registro nuevo que lo referencia.
- Comenta **por qué** existe cada regla, citando el artículo de la ley cuando lo haya.

## Ejecutar las comprobaciones en local

```sh
npm test                                   # pruebas unitarias (Node 20+)
npm run lint                               # ESLint
PGHOST=... PGUSER=postgres npm run test:db # reglas de la base de datos en un Postgres vacío
npm start & BASE_URL=http://localhost:8000 npm run test:e2e   # navegador (necesita Playwright)
```

### Contra un Supabase de verdad, en tu ordenador

Necesitas Docker y la [CLI de Supabase](https://supabase.com/docs/guides/local-development). `supabase start` levanta una copia local con todas las migraciones y la función de servidor; nada sale de tu ordenador.

```sh
supabase start
eval "$(supabase status -o env)"
# Apunta la web a la copia local (no hagas commit de este cambio):
echo "export const SUPABASE = Object.freeze({ url: '$API_URL', publishableKey: '$ANON_KEY' });" > js/config.js
npm start &
API_URL=$API_URL SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY DB_URL=$DB_URL npm run test:supabase
git checkout js/config.js
supabase stop
```

Las claves que imprime `supabase status` son las de la copia local, iguales para todo el mundo. **No** son las del proyecto de verdad.

## Librerías de terceros

La web solo usa dos librerías: **supabase-js** (conexión con la base de datos) y **qrcode-generator** (dibujo del QR). Las dos tienen **versión exacta**, sin rangos tipo `^2`, para que nadie pueda cambiar el código que se ejecuta sin que lo veamos.

- Las versiones se declaran **solo** en [`js/libs.js`](js/libs.js) y en `devDependencies` de `package.json`, y tienen que coincidir. `npm test` lo comprueba.
- Ya están copiadas en `js/vendor/`, con su huella en `js/vendor/manifest.js`. Si faltara alguna, la app la cargaría de jsDelivr con esa misma versión exacta.
- Para volver a generarlas (por ejemplo, al actualizar una versión):

  ```sh
  npm ci          # instala exactamente las versiones de package.json
  npm run vendor  # las empaqueta en js/vendor/ y anota su huella SHA-384
  ```

  Haz commit de `js/vendor/` y de `package-lock.json`. `npm test` comprueba que cada archivo coincide con su huella.
- Para actualizar una librería: cambia la versión en los dos sitios, revisa sus notas de versión, vuelve a ejecutar `npm run vendor` y abre una PR solo con ese cambio.

## Secretos

No subas nunca secretos al repositorio. La URL de Supabase y la clave *publishable* de `js/config.js` son públicas por diseño. La clave `service_role`, las contraseñas de la base de datos y `terraform.tfvars` no deben estar nunca en el repositorio. La función de servidor recibe la clave `service_role` de Supabase como variable de entorno; no hay que configurarla a mano.
