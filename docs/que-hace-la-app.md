# Qué hace jornada

> Documento funcional, en castellano, para entender la aplicación **antes** de probarla. La parte legal de cada función está en [ley-registro-jornada.md](ley-registro-jornada.md).
>
> La app se llama **jornada** en castellano y **punchclock** en inglés.

## En una frase

**jornada** es una web para que cada persona **fiche su entrada, sus pausas y su salida**. Nunca deja borrar ni cambiar un fichaje sin dejar rastro, y permite a la empresa, a los trabajadores y a la Inspección **consultar y exportar** los registros.

La web está en **castellano e inglés**: se cambia con el selector **ES / EN** de la cabecera.

---

## Cómo funciona, en tres dibujos

### 1. El día a día: fichar

```mermaid
flowchart TD
    A([Llegas al bar]) --> B{¿Dónde fichas?}
    B -->|En la tablet del bar| C[Tocas tu nombre]
    C --> D[Escribes tu PIN secreto]
    B -->|En tu móvil| E[Escaneas el código QR<br/>que enseña la tablet]
    D --> F[Pulsas ENTRAR]
    E --> F
    F --> G[El servidor apunta la hora exacta<br/>no la pone tu móvil]
    G --> H[(Se guarda con una huella digital<br/>y ya no se puede borrar ni cambiar)]
    H --> I[Igual para PAUSA, VOLVER y SALIR]
```

El código QR cambia cada 30 segundos, así que solo sirve si estás en el bar. No se usa ni huella dactilar, ni cara, ni GPS.

### 2. Cuando algo está mal: corregir

```mermaid
flowchart TD
    A([Alguien ve un error<br/>p. ej. olvidó fichar la salida]) --> B[Propone una corrección<br/>con el motivo]
    B --> C{La otra parte...}
    C -->|Acepta| D[Se aplica]
    C -->|Rechaza y explica por qué| E{¿Quién la propuso?}
    E -->|El trabajador| F[No se aplica]
    E -->|El encargado| R[Los representantes de la plantilla<br/>ven el desacuerdo al momento]
    R --> G[El encargado puede aplicarla igualmente<br/>pero el desacuerdo del trabajador<br/>queda escrito al lado para siempre]
    D --> H[(El fichaje original NO se borra:<br/>queda marcado como corregido)]
    G --> H
```

### 3. Fin de mes: resumen, nómina, archivo e Inspección

```mermaid
flowchart LR
    A[Fichajes del mes] --> B[La app suma las horas<br/>ordinarias, extra y ausencias]
    B --> C[Resumen mensual<br/>con la nómina]
    C --> D[El trabajador pulsa<br/>'He recibido mi resumen']
    A --> E[(Archivo mensual<br/>bloqueado 4 años)]
    A --> F[Sello de tiempo diario<br/>de una autoridad externa]
    A --> G[La Inspección, cuando la empresa<br/>le da acceso, consulta y exporta]
```

---

## Las dos fases

| | Demo (`?demo=1`) | Versión con Supabase |
| --- | --- | --- |
| Dónde se guardan los datos | En el navegador | En una base de datos en la UE (Fráncfort) |
| Datos | **Solo ficticios** | Reales (en el proyecto del bar) |
| Quién pone la hora | El dispositivo | El **servidor** (no se puede falsear) |
| Inicio de sesión | Nombre y PIN de prueba | Correo y contraseña (+ verificación en dos pasos para encargados) |
| Modificar o borrar | Se **detecta** | Desde la app se **impide**; un cambio hecho directamente en la base de datos se **detecta** (y, con el sello de tiempo, también ante terceros) |
| Copias y archivo | No | Copias diarias (plan Pro de Supabase), archivo mensual de 4 años y sello de tiempo (estos dos, pendientes de activar: [archivo.md](archivo.md)) |

---

## Los perfiles

| Perfil | Qué ve | Qué puede hacer | Por qué (ley) |
| --- | --- | --- | --- |
| **Trabajador** | Solo lo suyo | Fichar, ver sus horas y ausencias, proponer correcciones, responder a las que le propongan, imprimir y confirmar su resumen, crear su PIN | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34); proyecto RD art. 6.1 |
| **Encargado** | Todo | Lo anterior, ver quién trabaja ahora, avisos, ausencias, correcciones de cualquiera, exportar, dar acceso a la Inspección y **administrar** (personas, cuentas, PIN y datos del bar) | ET 34.9 ("la empresa garantizará") |
| **Representante de la plantilla** | Todos los fichajes y correcciones, solo lectura | Consultar, exportar, verificar integridad y ver los **desacuerdos**. Sin fecha de caducidad. No ve ausencias, acuses de nómina ni el registro de accesos | ET 34.9; proyecto RD art. 4.b y 6.2 |
| **Inspección** | Todo, solo lectura | Consultar, exportar, verificar integridad. **Solo mientras el encargado le da acceso** | ET 34.9; proyecto RD art. 6.3 |
| **Tablet del bar** | Solo los nombres | Mostrar el teclado de PIN y el código QR. No ve fichajes | Proyecto RD art. 4.a y 4.e |

---

## Cómo se ficha

### Tres formas

| Forma | Cómo | Cuándo usarla |
| --- | --- | --- |
| **Tablet del bar** | Tocas tu nombre y escribes tu PIN | La forma normal |
| **Móvil + QR** | Escaneas el código de la tablet con la cámara | Si hay cola en la tablet |
| **App en el móvil** | Entras con tu usuario y pulsas el botón | Solo si la empresa no exige estar en el bar |

La empresa puede activar **"presencia obligatoria"**: entonces solo valen la tablet y el QR.

### El PIN

- De 4 a 6 cifras. Lo crea cada persona en **Ajustes** y **nadie más lo conoce**: ni el encargado puede verlo, porque se guarda cifrado.
- Tras **5 intentos fallidos**, ese PIN se bloquea 15 minutos.

### Los botones

Solo aparece el botón que tiene sentido en cada momento:

| Situación | Botones | Qué registra |
| --- | --- | --- |
| Fuera del trabajo | **Entrar** | Inicio de jornada |
| Trabajando | **Pausa** o **Salir** | Inicio de pausa / fin de jornada |
| En pausa | **Volver** | Fin de la pausa |

### Sin conexión

Si se cae internet al fichar desde el móvil, el fichaje **se guarda en el móvil** con su hora. Al volver la conexión se envía como una **corrección marcada como "incidencia técnica"**, que el encargado confirma ([proyecto RD art. 4.d](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf)).

### Colores de día y de noche

En la cabecera hay un botón para cambiar entre **modo día** (claro y tranquilo) y **modo noche** (oscuro, para el turno de cierre). Cada móvil o tablet recuerda su elección; si nadie lo toca, sigue el ajuste del dispositivo.

| Día | Noche |
| --- | --- |
| <img src="img/punch-day.png" alt="Fichar en modo día: Trabajando, con los botones Salir y Pausa" width="300"> | <img src="img/punch-night.png" alt="Lo mismo en modo noche" width="300"> |

### Sesión en dispositivos compartidos

La sesión **se cierra sola tras 2 minutos sin uso**, para que nadie fiche por otro. En la tablet, si alguien deja el PIN a medias, se cancela a los 30 segundos.

---

## Cómo calcula las horas

1. Una **jornada** va de **Entrar** a **Salir**; las **pausas** se restan.
2. Puede haber **varias jornadas en un día** (turno partido).
3. Una jornada que **cruza la medianoche** cuenta entera para **el día en que empezó**.
4. Cada semana (lunes a domingo), lo que supera las **horas pactadas** son **horas extra** (jornada completa, [ET 35.5](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35)) o **complementarias** (tiempo parcial, [ET 12.4.c](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12)).

**Ejemplo, turno partido con cierre tarde:** 12:00–16:00 y 20:00–01:15 con 15 minutos de pausa = **9 h 00 min**, todo en el día en que empezó.

> ⚠️ **Simplificación.** El cómputo real depende del convenio colectivo (cómputo anual, distribución irregular). Hay que ajustarlo al convenio de hostelería aplicable.

### Avisos al encargado

La app no bloquea nada, pero avisa ([ET 34.3 y 34.4](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34)):

- Más de **9 horas** en un día.
- Menos de **12 horas** de descanso entre jornadas.
- Más de **6 horas seguidas** sin pausa.
- Una jornada **sin salida** de un día anterior.
- **Fichajes en un día de ausencia** (vacaciones, baja…).

### Recordatorios a cada persona

Al entrar, cada uno ve lo que tiene pendiente: correcciones esperando su respuesta, una jornada sin salida, fichajes guardados sin conexión o que todavía no ha creado su PIN.

---

## Ausencias

El encargado registra **vacaciones, bajas, permisos y festivos**. Aparecen en el mes de cada persona y en su resumen. Como todo lo demás, **no se borran**: si hay un error, se anula (queda constancia) y se crea de nuevo. No se anotan datos médicos.

---

## Resumen mensual y "He recibido"

- Cada mes se puede **imprimir o guardar en PDF** el resumen de cada persona, para entregarlo con la nómina ([ET 12.4.c](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12) y [35.5](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35)).
- Cuando el mes ha terminado, el trabajador pulsa **"He recibido mi resumen"**. Se guarda una huella del resumen exacto que vio.
- Si después cambia (por ejemplo, por una corrección), la app avisa: **"El resumen ha cambiado desde que se recibió"**.

---

## Cómo se demuestra que nadie ha manipulado nada

Tres capas, de dentro afuera:

1. **La base de datos no deja** modificar ni borrar fichajes, correcciones, ausencias, recibos ni el registro de accesos.
2. **Cadena de huellas (SHA-256):** cada registro lleva una huella calculada con su contenido y con la huella del anterior. Si alguien cambiara uno a escondidas, se rompería la cadena. El botón **"Verificar integridad"** la recalcula.
3. **Sello de tiempo externo (diario):** una autoridad de sellado firma el último eslabón de la cadena cada día. Así se demuestra ante terceros que el historial ya era así ese día, incluso frente al administrador de la base de datos. Ver [archivo.md](archivo.md).

---

## La Inspección de Trabajo

- La cuenta de la Inspección **no tiene acceso por defecto**.
- Cuando la Inspección lo pide, el encargado pulsa **"Dar acceso 7 días"** en **Exportar**. Puede retirarlo cuando quiera.
- Mientras tiene acceso, la Inspección puede **consultar a distancia**, exportar y verificar ([proyecto RD art. 6.3](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf)).

## Los representantes de la plantilla

Si el bar tiene **comité de empresa** o **delegado de personal**, la ley les da derecho a ver y copiar el registro ([proyecto RD art. 6.2](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf)) y a enterarse cuando un trabajador no está de acuerdo con una corrección (art. 4.b).

- El encargado les crea una cuenta con el perfil **Representante de la plantilla**, en **Administración**.
- Al entrar, lo primero que ven es **Desacuerdos de la plantilla**: las correcciones que un trabajador ha rechazado, primero las que siguen abiertas y después las que el encargado aplicó igualmente.
- Pueden ver el mes de cualquier persona, exportar a CSV y verificar la integridad. **No pueden** fichar, proponer correcciones ni administrar.
- **No ven** ausencias (pueden incluir bajas médicas, que son datos de salud), acuses de nómina ni el registro de accesos: solo lo que forma parte del registro de jornada.
- Si el delegado también trabaja en el bar, tiene **dos perfiles**: el suyo de trabajador, para fichar, y el de representante. Cada uno con su correo (vale `nombre+delegado@gmail.com`).

```mermaid
flowchart LR
    A[El encargado propone<br/>cambiar un fichaje] --> B[El trabajador lo rechaza<br/>y explica por qué]
    B --> C[(Registro de accesos:<br/>desacuerdo comunicado<br/>a los representantes)]
    B --> D[Los representantes lo ven en<br/>Desacuerdos de la plantilla]
    D --> E[Pueden hablar con la empresa<br/>antes de que se aplique]
```

## Registro de accesos

Queda apuntado, sin posibilidad de borrarlo, **quién** inicia sesión, exporta, imprime resúmenes, verifica la integridad, cambia su PIN o da y retira acceso a la Inspección, y **cada desacuerdo comunicado a los representantes**.

## Seguridad de las cuentas

- Los encargados pueden activar la **verificación en dos pasos** (contraseña + código de una app como Google Authenticator) en **Ajustes**. Una vez activada, su cuenta **no ve nada** sin el código.
- No se puede crear una cuenta por libre: las crea el encargado desde el panel de administración.

---

## Alta de una empresa

jornada sirve para cualquier negocio, no solo para un bar: cada empresa se da de alta sola y sus datos quedan separados de los de las demás por la propia base de datos.

```mermaid
flowchart TD
    A([El dueño o encargado<br/>entra en jornada.bendi.dev]) --> B[Pulsa Crear mi empresa:<br/>negocio, su nombre, correo,<br/>contraseña y código de invitación]
    B --> C[Confirma su correo]
    C --> D[Crea la empresa.<br/>Queda como encargado]
    D --> E[Primeros pasos:<br/>añadir al equipo, crear sus cuentas,<br/>preparar la tablet, PIN y dos pasos]
    E --> F[Cada persona recibe su enlace<br/>y crea su contraseña]
    X([Alguien sin invitación]) -.->|puede crear su propia empresa,<br/>pero nunca entrar en otra| D
```

- Una cuenta solo puede crear **una** empresa.
- Los trabajadores **no se registran por su cuenta**: los invita su encargado ([proyecto RD art. 4.e](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf): el registro no puede estar al alcance de quien no tenga que usarlo).
- Durante la prueba, crear una empresa pide un **código de invitación**. Abrirlo a todo el mundo es un ajuste, sin cambiar el código ([puesta en marcha](puesta-en-marcha.md#3-quién-puede-crear-una-empresa)).
- Para una empresa nueva, la pestaña **Administración** muestra unos **primeros pasos** que desaparecen cuando están hechos.

## Panel de administración

El encargado lo gestiona todo desde la pestaña **Administración**, sin entrar en Supabase:

```mermaid
flowchart TD
    A[El encargado añade a la persona<br/>nombre, perfil, contrato y horas] --> B[Pulsa Crear cuenta<br/>y escribe su correo]
    B --> C[La app genera un enlace de alta<br/>de un solo uso, también como QR]
    C --> D[Se lo envía por WhatsApp<br/>o se lo enseña para escanearlo]
    D --> E[La persona lo abre<br/>y crea SU contraseña]
    E --> F[En Ajustes crea su PIN<br/>para la tablet del bar]
```

| Qué | Para qué |
| --- | --- |
| **Datos del bar** | Nombre y **presencia obligatoria** (solo se ficha en la tablet o con su QR) |
| **Añadir / Editar** | Nombre, perfil (trabajador, encargado, representante, Inspección o tablet), contrato y horas semanales |
| **Crear cuenta** | Genera el enlace de alta. El encargado **nunca conoce** la contraseña |
| **Enlace para nueva contraseña** | Si alguien la olvida |
| **Borrar PIN / Desbloquear PIN** | Si alguien olvida su PIN o lo bloquea por equivocarse 5 veces |
| **Dar de baja / Reactivar** | Quien deja el bar no puede entrar ni fichar, pero sus registros se conservan 4 años |

Las cuentas las crea una **función en el servidor de Supabase**: es el único sitio donde existe la clave maestra, que nunca llega al navegador. Cada acción queda en el **registro de accesos**, con el antes y el después.

En la **demo** no hay correos: al crear una cuenta, la app enseña un PIN temporal que la persona cambia en **Ajustes**.

---

## Cómo sacar los datos

| Qué | Formato | Quién |
| --- | --- | --- |
| Resumen mensual de una persona | Página imprimible o PDF | Trabajador, encargado, Inspección |
| Todos los fichajes de un mes | CSV (se abre en Excel) | Encargado, representantes, Inspección |
| Correcciones de un mes | CSV | Encargado, representantes, Inspección |

Los CSV incluyen la huella de cada registro.

---

## Cómo probar la demo

Abre la web con `?demo=1` al final de la dirección. Se cargan datos ficticios con casos difíciles a propósito:

| Nombre | Perfil | Jornada | PIN | Qué tiene para probar |
| --- | --- | --- | --- | --- |
| **Ana** | Encargada | Completa, 40 h | `1111` | Una corrección de Luis pendiente y un día largo sin pausa |
| **Luis** | Trabajador | Completa, 40 h | `2222` | Turnos partidos, cierres pasada la medianoche, horas extra y vacaciones próximas |
| **Marta** | Trabajadora | Parcial, 20 h | `3333` | Horas complementarias, un día de baja y una corrección del encargado pendiente de responder |
| **Comité de empresa** | Representante | — | `8888` | Ve los desacuerdos de la plantilla |
| **Inspección** | Inspección | — | `9999` | Acceso concedido 7 días |
| **Tablet del bar** | Tablet | — | `0000` | Pantalla de fichar con PIN y código QR |

### Pruebas sugeridas

1. Entra como **Luis** y ficha **Entrar**, **Pausa**, **Volver** y **Salir**.
2. En **Ajustes**, cámbiale el PIN. En **Mi mes**, ve al mes anterior y pulsa **He recibido mi resumen**.
3. Entra como **Marta** y **rechaza** la corrección del encargado escribiendo tu desacuerdo.
4. Entra como **Comité de empresa**: el desacuerdo de Marta aparece arriba del todo.
5. Entra como **Ana**: aplícala igualmente y comprueba que el desacuerdo sigue visible. Revisa **Avisos** y registra una **ausencia**.
6. En **Exportar**, **retira el acceso** a la Inspección e intenta entrar como Inspección: no podrá. Dale acceso otra vez.
7. En **Administración**, añade a una persona, pulsa **Crear cuenta** y entra con el PIN temporal que te enseña. Después, dala de baja.
8. Entra como **Tablet del bar**: toca a Marta, escribe `3333` y ficha. Prueba también un PIN equivocado.
9. Entra como **Inspección**: exporta el mes en CSV y pulsa **Verificar integridad**.
10. Para empezar de cero: **Reiniciar demo**, abajo del todo.
