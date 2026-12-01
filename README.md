<div align="center">

<img src="docs/img/logo.svg" alt="" width="96">

# jornada

**Registro de jornada para pequeños negocios en España. Nació para un bar y sirve para cualquiera.**
*En inglés, la app se llama **punchclock**.*

Se ficha en la tablet del bar con un PIN o desde el móvil con un código QR que cambia cada 30 segundos.
Los registros no se pueden modificar ni borrar, cada cambio deja rastro,
y el trabajador, el encargado, los representantes de la plantilla y la Inspección de Trabajo ven exactamente lo que la ley les permite.

[![CI](https://github.com/serbenda/punchclock/actions/workflows/ci.yml/badge.svg?branch=development)](https://github.com/serbenda/punchclock/actions/workflows/ci.yml)
![Estado](https://img.shields.io/badge/estado-entorno%20de%20pruebas-a9781f)
![Interfaz](https://img.shields.io/badge/interfaz-ES%20%7C%20EN-1c2a23)
![Datos](https://img.shields.io/badge/datos-solo%20en%20la%20UE-2d7a4b)

**[Qué hace la app](docs/que-hace-la-app.md) · [La ley, artículo por artículo](docs/ley-registro-jornada.md) · [Puesta en marcha](docs/puesta-en-marcha.md)**

<img src="docs/img/tablet.png" alt="La tablet del bar: un reloj grande, un botón con el nombre de cada persona y un código para fichar desde el móvil" width="820">

</div>

> [!WARNING]
> **Entorno de pruebas.** Usa solo datos ficticios hasta que una gestoría o un abogado laboralista revise la configuración. Esto no es asesoramiento jurídico.

---

## Cómo funciona

Para entenderlo no hace falta saber nada de informática.

```mermaid
flowchart LR
    A([Llegas al bar]) --> B{¿Dónde fichas?}
    B -->|Tablet del bar| C[Tocas tu nombre<br/>y escribes tu PIN]
    B -->|Tu móvil| D[Escaneas el código QR<br/>de la tablet]
    C --> E[Fichas]
    D --> E
    E --> F[El servidor apunta<br/>la hora exacta]
    F --> G[(Se guarda con una huella.<br/>No se puede cambiar ni borrar)]
    G --> H[Resumen mensual<br/>con la nómina]
    G --> I[Archivo<br/>durante 4 años]
    G --> J[La Inspección consulta<br/>cuando el encargado le da acceso]
```

Los errores se arreglan con **correcciones**, nunca editando: una parte propone y la otra acepta o rechaza. Si un trabajador no está de acuerdo con una corrección del encargado, el encargado puede aplicarla, pero el desacuerdo del trabajador queda escrito al lado para siempre. [Ver los tres flujos completos →](docs/que-hace-la-app.md#cómo-funciona-en-tres-dibujos)

## Qué incluye

| | |
| --- | --- |
| 🟢 **Tres formas de fichar** | Tablet del bar con PIN personal, móvil con un código QR que cambia cada 30 s, o la app. Opción de exigir estar en el bar. Sin GPS, sin huella dactilar, sin reconocimiento facial. |
| 🔒 **A prueba de manipulaciones** | Tablas en las que solo se puede añadir, hora del servidor, cadena de huellas SHA-256, verificación de integridad con un clic y sello de tiempo diario RFC 3161 de una autoridad externa. |
| ✍️ **Correcciones con consentimiento** | Proponer, aceptar, rechazar con motivo, o aplicar dejando constancia del desacuerdo, como pide el proyecto de real decreto. |
| 🧮 **Horas que cuadran** | Turnos partidos, cierres pasada la medianoche, horas extra (jornada completa) y complementarias (tiempo parcial), ausencias y avisos de descansos y jornadas largas. |
| 🧾 **Resumen mensual** | Imprimible o en PDF, para entregar con la nómina. El trabajador confirma que lo ha recibido y se le avisa si cambia después. |
| 🏪 **Para cualquier negocio** | Cada empresa se da de alta sola y queda como encargado quien la crea. Los datos de cada una están separados por la base de datos. Durante la prueba, el alta pide un código de invitación. |
| 🛠️ **Panel de administración** | El encargado da de alta a las personas, les crea la cuenta con un enlace de un solo uso (sin conocer nunca su contraseña), gestiona sus PIN y los datos del bar. |
| 🤝 **Representantes de la plantilla** | Consultan y exportan todo el registro cuando quieran y ven al momento cada desacuerdo de un trabajador, sin acceso a bajas médicas ni nóminas. |
| 🕵️ **Inspección bajo demanda** | Cuenta de solo lectura que solo funciona mientras el encargado le da acceso, con fecha de caducidad. Cada acceso queda registrado. |
| 📴 **Funciona sin conexión** | Los fichajes hechos sin internet se guardan y se envían después como incidencia técnica. |
| 🌍 **Castellano e inglés** | Se cambia cuando quieras; las fechas siguen el idioma. |
| 📱 **Se instala como una app** | En el móvil y en la tablet, a pantalla completa y con apertura sin conexión. La tablet no se apaga mientras espera fichajes. |
| 🌗 **Día y noche** | Colores tranquilos de día y oscuros para el turno de cierre. Cada persona elige; si no, sigue el ajuste del móvil. |

<table>
  <tr>
    <td width="66%"><img src="docs/img/month.png" alt="El mes de un trabajador: tramos, ausencias, horas ordinarias y extra"></td>
    <td width="34%"><img src="docs/img/mobile-punch.png" alt="Fichar desde el móvil"></td>
  </tr>
</table>

## Probarlo

```sh
npm start                  # sirve la web en http://localhost:8000
open "http://localhost:8000/?demo=1"
```

Con `?demo=1` todo funciona en el navegador con datos ficticios; los PIN de prueba aparecen en la pantalla de inicio. Sin él, la app se conecta al proyecto de Supabase de [`js/config.js`](js/config.js).

No hay que compilar nada ni instalar dependencias: es HTML, CSS y módulos de JavaScript, que GitHub Pages sirve tal cual.

## Arquitectura

```mermaid
flowchart LR
    subgraph Navegador["Navegador · GitHub Pages"]
        UI[Pantallas<br/>js/views/] --> APP[js/app.js]
        APP --> LOGIC[Horas, correcciones,<br/>recibos, cola sin conexión]
        APP --> STORE{Almacenamiento}
    end
    STORE -->|?demo=1| DEMO[(localStorage)]
    STORE -->|por defecto| SB
    subgraph Supabase["Supabase · Fráncfort"]
        SB[Auth + API de datos] --> DB[(Postgres<br/>seguridad por filas · triggers · huellas)]
        FN[Función de servidor<br/>admin-accounts] --> SB
    end
    APP -->|altas y contraseñas| FN
    subgraph Archivo["Google Cloud · Madrid"]
        GCS[(Bucket con bloqueo<br/>de retención de 4 años)]
    end
    GH[GitHub Actions] -->|exportación mensual<br/>sello de tiempo diario| GCS
    GH -.->|usuario de solo lectura| DB
    TSA[Autoridad de<br/>sellado de tiempo] -->|RFC 3161| GH
```

Es la base de datos la que hace cumplir todas las reglas; el navegador solo muestra y pide. Ver [`supabase/migrations/`](supabase/migrations/).

| Capa | Qué garantiza |
| --- | --- |
| **Triggers de Postgres** | Hora del servidor, orden de los fichajes (no se puede entrar dos veces seguidas), nada se modifica ni se borra, cadena de huellas, reglas de las correcciones |
| **Seguridad por filas (RLS)** | Cada trabajador ve lo suyo; el encargado, los representantes y la Inspección, lo de su empresa; la tablet, solo los nombres |
| **Funciones con permisos propios** | PIN de la tablet con bloqueo, código QR rotativo, acceso de la Inspección, verificación de integridad y panel de administración |
| **Función de servidor** | Altas de cuentas y enlaces de nueva contraseña. Es el único sitio donde existe la clave maestra de Supabase |
| **Autenticación** | Correo y contraseña, doble factor para encargados (exigido por la base de datos) y altas libres cerradas |

## Estructura del proyecto

```
js/
  app.js                 punto de entrada: estado, acciones y pantallas según el perfil
  views/                 un módulo por pantalla (inicio, tablet, fichar, mes, correcciones, gestión, administración)
  timesheet.js           fichajes → jornadas, totales, horas extra, ausencias y avisos
  corrections.js         proponer / aceptar / rechazar / aplicar / retirar
  ledger.js              cadena de huellas en la que solo se añade
  store.js               almacenamiento de la demo (localStorage), con los mismos métodos que…
  supabase-store.js      …el almacenamiento con Supabase
  offline.js             cola sin conexión
  receipts.js            huella del resumen mensual
  i18n.js                textos en castellano e inglés
supabase/migrations/     esquema, reglas y seguridad de la base de datos
supabase/functions/      función de servidor para altas de cuentas
terraform/archive/       bucket del archivo de 4 años con Workload Identity Federation
scripts/                 exportación mensual y sello de tiempo diario
tests/                   pruebas unitarias (Node), de base de datos (SQL) y en navegador (Playwright)
docs/                    documentación y plantillas
```

El código y sus comentarios están en inglés; la documentación, en castellano.

## Pruebas

| Comando | Qué comprueba |
| --- | --- |
| `npm test` | Horas, horas extra, ausencias, correcciones, cadena de huellas, recibos, cola sin conexión, reglas de la tablet, representantes, administración y versiones exactas de las librerías |
| `npm run test:db` | 98 reglas de la base de datos en un Postgres real: hora del servidor, nada se borra, bloqueo de PIN, QR, presencia, correcciones, acceso de la Inspección, representantes, alta de empresas, doble factor, administración y detección de manipulaciones |
| `npm run test:e2e` | Todos los perfiles en un navegador real, los dos idiomas, sin conexión, la tablet, el QR y el panel de administración |
| `npm run test:supabase` | La misma web contra un **Supabase de verdad** levantado en local: alta de una empresa con código, inicio de sesión, alta de cuentas con la función de servidor, fichaje con la hora del servidor, representantes y verificación de integridad |
| `npm run lint` | ESLint |

Las cinco se ejecutan en cada PR con [GitHub Actions](.github/workflows/ci.yml).

## Documentación

- 📖 [Qué hace la app](docs/que-hace-la-app.md): perfiles, cómo se ficha, horas, correcciones y administración, con diagramas
- ⚖️ [La ley, artículo por artículo](docs/ley-registro-jornada.md): cada requisito con su enlace al BOE, el texto literal, una explicación sencilla y dónde lo cumple la app
- 🚀 [Puesta en marcha](docs/puesta-en-marcha.md): de la demo al uso real
- 🗄️ [Archivo y sello de tiempo](docs/archivo.md): el archivo de 4 años y los sellos diarios
- 📝 [Plantillas](docs/plantillas/): protocolo, información a la plantilla y registro de actividades, para revisar con la gestoría

## Estado

- [x] Prueba de concepto en el navegador
- [x] Proyecto de pruebas en Supabase (Fráncfort) con todas las reglas en la base de datos
- [x] Tablet, código QR, modo sin conexión, ausencias, recibos, acceso de la Inspección, registro de accesos y doble factor
- [x] Panel de administración con altas de cuentas por enlace de un solo uso
- [x] Perfil de representantes de la plantilla y aviso de desacuerdos
- [x] Librerías con versión exacta
- [x] Alta de empresas desde la web, con código de invitación durante la prueba
- [x] App instalable, tablet siempre encendida, vigilancia de caídas y librerías dentro del repositorio
- [ ] Correo propio (SMTP), captcha y contrato de encargo del tratamiento para abrir el alta a todo el mundo
- [x] Integración continua, infraestructura del archivo y flujo de sello de tiempo (inactivos hasta configurarlos)
- [ ] Revisión por la gestoría y ajuste al convenio colectivo
- [ ] Organización de Supabase a nombre del bar, en plan Pro
- [ ] Bucket del archivo creado y retención bloqueada
- [ ] Prestador de sellado de tiempo cualificado (eIDAS)

**Para quien desarrolla:** el proyecto sigue [project-template](https://github.com/serbenda/project-template). El estado, la hoja de ruta, las decisiones y el modelo de amenazas están en inglés en [`docs/STATE.md`](docs/STATE.md), [`docs/ROADMAP.md`](docs/ROADMAP.md), [`docs/decisions/`](docs/decisions/) y [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md); las reglas para agentes, en [`AGENTS.md`](AGENTS.md).

Consulta el [registro de cambios](CHANGELOG.md) y [cómo contribuir](CONTRIBUTING.md). Para problemas de seguridad: [SECURITY.md](SECURITY.md).
