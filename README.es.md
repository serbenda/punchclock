<div align="center">

<img src="docs/img/logo.svg" alt="" width="96">

# jornada

**Registro de jornada para pequeños negocios en España. Nació para un bar y sirve para cualquiera.**
*En inglés, la app se llama **punchclock**. [Read this in English](README.md).*

Se ficha en la tablet del bar con un PIN o desde el móvil con un código QR que cambia cada 30 segundos.
Los registros no se pueden modificar ni borrar, cada cambio deja rastro, y el trabajador, el encargado, los
representantes de la plantilla y la Inspección de Trabajo ven exactamente lo que la ley les permite.

[![CI](https://github.com/serbenda/punchclock/actions/workflows/ci.yml/badge.svg?branch=development)](https://github.com/serbenda/punchclock/actions/workflows/ci.yml)
![Estado](https://img.shields.io/badge/estado-prueba%20piloto-a9781f)
![Interfaz](https://img.shields.io/badge/interfaz-ES%20%7C%20EN-2b59c3)
![Datos](https://img.shields.io/badge/datos-solo%20en%20la%20UE-1d7f46)

**[Probar la demo](https://jornada.bendi.dev/?demo=1) · [Qué hace la app](docs/que-hace-la-app.md) · [La ley, artículo por artículo](docs/ley-registro-jornada.md) · [Puesta en marcha](docs/puesta-en-marcha.md)**

<img src="docs/img/tablet.png" alt="La tablet del bar: un reloj grande, un botón con el nombre de cada persona y un código para fichar desde el móvil" width="820">

</div>

> [!WARNING]
> **Prueba piloto.** Usa solo datos ficticios hasta que una gestoría o un abogado laboralista revise la configuración. Esto no es asesoramiento jurídico.

---

## Por qué

Desde 2019, toda empresa en España tiene que apuntar cada día a qué hora empieza y termina de trabajar cada persona
([Estatuto de los Trabajadores, art. 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34)), guardarlo
cuatro años y enseñarlo al trabajador, a sus representantes y a la Inspección de Trabajo. Una hoja de papel o un
Excel que cualquiera puede cambiar demuestran poco, y un proyecto de real decreto va a exigir que el registro sea
digital y no se pueda manipular. jornada lo resuelve sin necesidad de un departamento de personal.

## Cómo funciona

```mermaid
flowchart LR
    A([Llegas al trabajo]) --> B{¿Dónde fichas?}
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

Los errores se arreglan con **correcciones**, nunca editando: una parte propone y la otra acepta o rechaza. Si un
trabajador no está de acuerdo con una corrección del encargado, el encargado puede aplicarla igualmente, pero el
desacuerdo queda escrito al lado para siempre y los representantes de la plantilla lo ven en el momento.

## Qué incluye

| | |
| --- | --- |
| 🟢 **Tres formas de fichar** | Tablet del bar con PIN personal, móvil con un código QR que cambia cada 30 s, o la app. Opción de exigir estar en el local. Sin GPS, sin huella dactilar, sin reconocimiento facial. |
| 🔒 **Las manipulaciones se detectan** | Tablas en las que solo se puede añadir, hora del servidor, cadena de huellas SHA-256 y verificación de integridad con un clic; sello de tiempo diario RFC 3161 de una autoridad externa cuando se active el archivo ([docs/archivo.md](docs/archivo.md)). |
| ✍️ **Correcciones con consentimiento** | Proponer, aceptar, rechazar con motivo, o aplicar dejando constancia del desacuerdo, como pide el proyecto de real decreto. |
| 🧮 **Horas que cuadran** | Turnos partidos, cierres pasada la medianoche, horas extra (jornada completa) y complementarias (tiempo parcial), ausencias y avisos de descansos cortos y jornadas largas. |
| 🧾 **Resumen mensual** | Imprimible o en PDF, para entregar con la nómina. El trabajador confirma que lo ha recibido y se le avisa si cambia después. |
| 🏪 **Para cualquier negocio** | Cada empresa se da de alta sola y queda como encargado quien la crea. El equipo entra solo por invitación. La base de datos mantiene separados los datos de cada empresa. Durante la prueba, el alta pide un código de invitación. |
| 🛠️ **Panel de administración** | El encargado da de alta a las personas y les crea la cuenta con un enlace de un solo uso (sin conocer nunca su contraseña), y gestiona los PIN y los datos del negocio. |
| 🤝 **Representantes de la plantilla** | Consultan y exportan todo el registro cuando quieran y ven al momento cada desacuerdo, sin acceso a bajas médicas ni nóminas. |
| 🕵️ **Inspección bajo demanda** | Cuenta de solo lectura que solo funciona mientras el encargado le da acceso, con fecha de caducidad. Cada acceso queda registrado. |
| 📴 **Funciona sin conexión** | Los fichajes hechos sin internet se guardan y se envían después como incidencia técnica. |
| 📱 **Se instala como una app** | En el móvil y en la tablet, a pantalla completa y con apertura sin conexión. La pantalla de la tablet no se apaga mientras espera fichajes. |
| 🌗 **Día y noche** | Colores tranquilos de día y oscuros para el turno de cierre. Cada persona elige; si no, sigue el ajuste del dispositivo. |
| 🌍 **Castellano e inglés** | Se cambia cuando quieras; las fechas siguen el idioma. |

<table>
  <tr>
    <td width="66%"><img src="docs/img/month.png" alt="El mes de un trabajador: tramos, ausencias, horas ordinarias y extra"></td>
    <td width="34%"><img src="docs/img/mobile-punch.png" alt="Fichar desde el móvil"></td>
  </tr>
</table>

## Probarlo

**En el navegador, sin cuenta:** abre [jornada.bendi.dev/?demo=1](https://jornada.bendi.dev/?demo=1). Todo funciona en
tu navegador con datos ficticios y se entra con un PIN:

| Perfil | PIN | Qué verás |
| --- | --- | --- |
| Tablet del bar | `0000` | La pantalla de la barra: nombres, teclado del PIN y el código QR que cambia |
| Luis (trabajador) | `2222` | Su estado, los fichajes de hoy y su mes |
| Ana (encargada) | `1111` | Quién trabaja ahora, correcciones, avisos, administración y exportaciones |
| Comité de empresa | `8888` | Todo el registro y cada desacuerdo |
| Inspección | `9999` | Acceso de solo lectura y descargas |

**En local:**

```sh
npm start                  # sirve la web en http://localhost:8000
open "http://localhost:8000/?demo=1"
```

No hay que compilar nada: es HTML, CSS y módulos de JavaScript que GitHub Pages sirve tal cual. Sin `?demo=1`, la
app se conecta al proyecto de Supabase de [`js/config.js`](js/config.js).

**Con datos reales:** [`scripts/demo-company.sql`](scripts/demo-company.sql) crea *Bar La Esquina*, una empresa
ficticia con ocho perfiles y tres semanas de fichajes, correcciones y ausencias, sellados igual que la base de datos
sella los registros reales, así que la verificación de integridad sale bien.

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

Es la base de datos la que hace cumplir todas las reglas; el navegador solo muestra y pide. Ver
[`supabase/migrations/`](supabase/migrations/).

| Capa | Qué garantiza |
| --- | --- |
| **Triggers de Postgres** | Hora del servidor, orden de los fichajes (no se puede entrar dos veces seguidas), nada se modifica ni se borra, cadena de huellas, reglas de las correcciones |
| **Seguridad por filas (RLS)** | Cada trabajador ve lo suyo; el encargado, los representantes y la Inspección, lo de su empresa; la tablet, solo los nombres |
| **Funciones con permisos propios** | PIN de la tablet con bloqueo, código QR rotativo, acceso de la Inspección, verificación de integridad, panel de administración y alta de empresas |
| **Función de servidor** | Altas de cuentas y enlaces de nueva contraseña. Es el único sitio donde existe la clave maestra de Supabase |
| **Autenticación** | Correo y contraseña, doble factor para encargados (exigido por la base de datos), equipo solo por invitación |
| **La propia web** | Una política de seguridad de contenido (CSP) que solo carga el código de la app; librerías dentro del repositorio con su huella SHA-384 |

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
  libs.js, vendor/       librerías de terceros, con versión fija y copiadas en el repositorio
supabase/migrations/     esquema, reglas y seguridad de la base de datos
supabase/functions/      función de servidor para altas de cuentas
terraform/archive/       bucket del archivo de 4 años con Workload Identity Federation
scripts/                 exportación mensual, sello de tiempo diario, empresa de prueba y librerías
tests/                   pruebas unitarias (Node), de base de datos (SQL) y en navegador (Playwright)
docs/                    documentación del proyecto (inglés) y de la app (castellano)
```

## Pruebas

| Comando | Qué comprueba |
| --- | --- |
| `npm test` | Horas, horas extra, ausencias, correcciones, cadena de huellas, recibos, cola sin conexión, reglas de la tablet, representantes, administración, la app instalable y las versiones y huellas de las librerías |
| `npm run test:db` | 111 reglas de la base de datos en un Postgres real: hora del servidor, nada se borra, bloqueo de PIN, QR, presencia, correcciones, acceso de la Inspección, representantes, alta de empresas, doble factor, administración y detección de manipulaciones |
| `npm run test:e2e` | Todos los perfiles en un navegador real, los dos idiomas, sin conexión, la tablet, el QR y el panel de administración |
| `npm run test:supabase` | La misma web contra un **Supabase de verdad** levantado en local: alta de una empresa con código, inicio de sesión, alta de cuentas con la función de servidor, fichaje con la hora del servidor, representantes y verificación de integridad |
| `npm run lint` | ESLint |

Cada pull request ejecuta estas cinco y además las comprobaciones de
[project-template](https://github.com/serbenda/project-template): secretos, autoría, el hook de seguridad, análisis
estático (Semgrep), dependencias (OSV-Scanner) y el registro de cambios.

## Documentación

Para quien usa la app (en castellano):

- 📖 [Qué hace la app](docs/que-hace-la-app.md): perfiles, cómo se ficha, horas, correcciones y administración, con diagramas
- ⚖️ [La ley, artículo por artículo](docs/ley-registro-jornada.md): cada requisito con su enlace al BOE, el texto literal, una explicación sencilla y dónde lo cumple la app
- 🚀 [Puesta en marcha](docs/puesta-en-marcha.md): de la demo al uso real
- 🗄️ [Archivo y sello de tiempo](docs/archivo.md): el archivo de 4 años y los sellos diarios
- 📝 [Plantillas](docs/plantillas/): protocolo, información a la plantilla y registro de actividades, para revisar con la gestoría

Para quien la desarrolla (en inglés), según [project-template](https://github.com/serbenda/project-template):

- [STATE](docs/STATE.md), [ROADMAP](docs/ROADMAP.md), [VISION](docs/VISION.md) y [ARCHITECTURE](docs/ARCHITECTURE.md)
- [THREAT_MODEL](docs/THREAT_MODEL.md), [RISKS](docs/RISKS.md) y las [decisiones](docs/decisions/)
- [SETUP](docs/SETUP.md), [Definition of Done](docs/DEFINITION_OF_DONE.md) y el [WORKLOG](docs/WORKLOG.md)
- Reglas para agentes de IA: [AGENTS.md](AGENTS.md)

## Estado

- [x] Prueba de concepto en el navegador
- [x] Proyecto de pruebas en Supabase (Fráncfort) con todas las reglas en la base de datos
- [x] Tablet, código QR, modo sin conexión, ausencias, recibos, acceso de la Inspección, registro de accesos y doble factor
- [x] Panel de administración con altas por enlace de un solo uso
- [x] Representantes de la plantilla y aviso de desacuerdos
- [x] Alta de empresas desde la web, con código de invitación durante la prueba
- [x] App instalable, tablet siempre encendida, vigilancia de caídas, librerías dentro del repositorio y CSP
- [x] Integración continua, infraestructura del archivo y flujo de sello de tiempo (inactivos hasta configurarlos)
- [x] Adaptado a [project-template](https://github.com/serbenda/project-template)
- [ ] Revisión por la gestoría y horas según el convenio colectivo
- [ ] Varios locales bajo una misma cuenta
- [ ] Organización de Supabase a nombre del negocio, en plan Pro
- [ ] Bucket del archivo creado y retención bloqueada
- [ ] Correo propio (SMTP), captcha y contrato de encargo del tratamiento antes de abrir el alta a todo el mundo
- [ ] Prestador de sellado de tiempo cualificado (eIDAS)

Consulta el [registro de cambios](CHANGELOG.md) y [cómo contribuir](CONTRIBUTING.md). Para problemas de seguridad:
[SECURITY.md](SECURITY.md).
