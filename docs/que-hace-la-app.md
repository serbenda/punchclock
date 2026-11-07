# Qué hace punchclock

> Documento funcional, en castellano, para entender la aplicación **antes** de probarla. La parte legal de cada función está en [ley-registro-jornada.md](ley-registro-jornada.md).

## En una frase

punchclock es una web para que cada trabajador **fiche su entrada, pausas y salida**, que **nunca deja borrar ni cambiar un fichaje sin rastro**, y que permite a la empresa, a los trabajadores y a la Inspección **consultar y exportar** los registros.

La web está en **castellano e inglés**: se cambia con el selector **ES / EN** de la cabecera, y las fechas se muestran en el formato de cada idioma.

## Las dos fases

| | POC (esta versión) | Versión real |
| --- | --- | --- |
| Dónde se guardan los datos | En el navegador (localStorage) | Supabase (base de datos en la UE) |
| Datos | **Solo ficticios** | Reales de la plantilla |
| Quién pone la hora | El dispositivo | El servidor (no se puede falsear) |
| Copias de seguridad | No | Diarias + archivo mensual 4 años |
| Para qué sirve | Ver y probar cómo funciona | Usarla como registro oficial |

> ⚠️ **No uses la POC con datos reales.** Los datos solo viven en tu navegador: si borras la caché, se pierden, y la hora la pone el propio dispositivo.

---

## Los perfiles

Cada persona entra con **su nombre y un PIN de 4 cifras**. Hay tres perfiles, cada uno con lo que la ley le permite ver:

| Perfil | Qué ve | Qué puede hacer | Por qué (ley) |
| --- | --- | --- | --- |
| **Trabajador** | Solo sus propios fichajes | Fichar, ver sus totales, proponer correcciones, aceptar o rechazar las que le propongan, imprimir su resumen mensual | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34); proyecto RD art. 6.1 |
| **Encargado** | Los fichajes de todos | Todo lo anterior, ver quién está trabajando ahora, proponer correcciones a cualquiera, registrar incidencias, exportar | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) ("la empresa garantizará") |
| **Inspección** | Los fichajes de todos | **Solo consultar**, exportar y comprobar que nadie ha manipulado nada | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34); proyecto RD art. 6.3 |

El encargado también es trabajador: ficha igual que los demás.

---

## Cómo se ficha

### Los cuatro botones

La pantalla del trabajador muestra solo el botón que tiene sentido en cada momento:

| Situación actual | Botón disponible | Qué registra |
| --- | --- | --- |
| Fuera del trabajo | **Entrar** | Inicio de jornada |
| Trabajando | **Pausa** o **Salir** | Inicio de pausa / fin de jornada |
| En pausa | **Volver** | Fin de la pausa |

Así es imposible, por ejemplo, salir dos veces seguidas o volver de una pausa que no existe.

Debajo aparecen los fichajes de **hoy** como sellos de colores (verde entrar, ámbar pausa, rojo salir). Si anoche se cerró pasada la medianoche, esa salida sigue perteneciendo a la jornada de ayer.

En una tablet compartida, la sesión **se cierra sola tras 2 minutos sin uso**, para que nadie fiche por otro.

### Qué se guarda en cada fichaje

| Dato | Ejemplo | Por qué |
| --- | --- | --- |
| Quién | Luis | Proyecto RD art. 3.a |
| Qué | Entrar | ET 34.9 |
| Cuándo | 07/11/2026 12:58 | ET 34.9 (hora y minuto) |
| Modalidad | Presencial | Proyecto RD art. 3.e |
| Origen | Fichaje propio o corrección | Proyecto RD art. 3.k |
| Huella (hash) | `a3f9…` | Detecta manipulaciones (proyecto RD art. 2.2.b) |

### Dónde se ficha

La ley exige fichar **en el momento** de empezar y terminar (proyecto RD art. 4.a). No obliga a un aparato concreto. La propuesta para el bar:

- **Tablet fija** en una zona interna del local (no a la vista de los clientes, proyecto RD art. 4.e), con la web abierta. Cada uno elige su nombre y teclea su PIN.
- **Opcional, más adelante:** fichar desde el móvil escaneando un **código QR** que la tablet cambia cada pocos segundos. Demuestra que la persona está en el bar **sin usar GPS** ([LOPDGDD art. 90](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a90)).

---

## Cómo calcula las horas

### La jornada de cada día

1. Una **jornada** va de **Entrar** a **Salir**.
2. Las **pausas** (de **Pausa** a **Volver**) se restan: no son tiempo de trabajo.
3. Puede haber **varias jornadas en un día** (turno partido: comida y cena).
4. Si una jornada **cruza la medianoche** (entrar a las 19:00 y salir a la 01:30), cuenta entera para **el día en que empezó**.

**Ejemplo, turno partido con cierre tarde:**

| Hora | Fichaje |
| --- | --- |
| 12:00 | Entrar |
| 16:00 | Salir |
| 20:00 | Entrar |
| 22:30 | Pausa |
| 22:45 | Volver |
| 01:15 (día siguiente) | Salir |

Total del día: 4 h (comida) + 5 h 15 min − 15 min de pausa = **9 h 00 min**, todo en el día en que empezó.

### Horas ordinarias, extra y complementarias

Cada trabajador tiene en su ficha el **tipo de jornada** (completa o parcial) y sus **horas semanales pactadas**.

- Se suman las horas de cada **semana** (lunes a domingo).
- Lo que no supera las horas pactadas son **horas ordinarias**.
- Lo que las supera:
  - En **jornada completa** → **horas extra** ([ET 35.5](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35)).
  - En **tiempo parcial** → **horas complementarias**, porque no pueden hacer extra ([ET 12.4.c](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12)).

> ⚠️ **Simplificación de la POC.** En la realidad, el cómputo depende del convenio colectivo (por ejemplo, cómputo anual o distribución irregular). La versión real tendrá que ajustarse a lo que diga el convenio de hostelería aplicable.

### Avisos

La app no bloquea nada, pero avisa al encargado cuando ve algo que puede incumplir el Estatuto ([art. 34.3 y 34.4](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34)):

- Más de **9 horas** de trabajo en un día.
- Menos de **12 horas** de descanso entre el final de una jornada y el principio de la siguiente.
- Más de **6 horas seguidas** sin pausa.
- Una jornada **abierta** (alguien entró y no ha salido) de un día anterior: seguramente se olvidó de fichar la salida.

---

## Cómo se corrige un error

Nada se borra ni se cambia. Una corrección es **un registro nuevo** que dice qué fichaje queda sustituido y por qué ([proyecto RD art. 4.b](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf)).

### Tipos de corrección

| Tipo | Cuándo se usa | Ejemplo |
| --- | --- | --- |
| **Cambiar la hora** | Se fichó tarde o temprano | "Salí a las 00:45, no a la 01:30" |
| **Añadir un fichaje** | Se olvidó fichar, o falló el sistema (incidencia) | "Olvidé fichar la salida a las 23:30" |
| **Anular un fichaje** | Se fichó dos veces por error | "Pulsé Entrar dos veces" |

### El flujo

```
  Alguien PROPONE la corrección (con motivo)
                 │
                 ▼
     La otra parte RESPONDE
        │                 │
     ACEPTA            RECHAZA (escribe su discrepancia)
        │                 │
        ▼                 ▼
    Se aplica      ¿La propuso el encargado?
                     │              │
                    SÍ              NO
                     │              │
                     ▼              ▼
     El encargado puede      No se aplica
     aplicarla igualmente:
     queda la corrección
     Y la discrepancia
     del trabajador al lado
```

- Si el **trabajador** propone y el **encargado** acepta → se aplica.
- Si el **encargado** propone y el **trabajador** acepta → se aplica.
- Si el **encargado** propone y el **trabajador** rechaza → el encargado puede **aplicarla igualmente**, pero la **discrepancia del trabajador queda visible** para siempre, también para la Inspección. Es exactamente lo que dice el proyecto de real decreto.
- Si el **trabajador** propone y el **encargado** rechaza → no se aplica, y queda el motivo del rechazo.

En todos los casos se guarda: quién propuso, cuándo, el motivo, quién respondió, cuándo y qué dijo. El fichaje original sigue ahí, marcado como "corregido".

---

## Cómo se demuestra que no se ha manipulado

Cada fichaje y cada paso de una corrección se guardan con una **huella digital (hash SHA-256)** calculada a partir de su contenido **y de la huella del registro anterior**. Es una cadena:

```
 Fichaje 1 ──► huella A
 Fichaje 2 + huella A ──► huella B
 Fichaje 3 + huella B ──► huella C
```

Si alguien cambiara el fichaje 2 a escondidas, su huella ya no coincidiría y **se rompería toda la cadena** desde ese punto. El perfil Inspección tiene un botón **"Verificar integridad"** que recalcula todas las huellas y dice si la cadena está intacta.

> En la POC el registro está en el navegador y se podría manipular con las herramientas del desarrollador; precisamente por eso la verificación lo detectaría. En la versión real, además, la base de datos **no permite** modificar ni borrar.

---

## Cómo se sacan los datos

| Qué | Formato | Quién | Para qué |
| --- | --- | --- | --- |
| **Resumen mensual** de un trabajador | Página imprimible (o "Guardar como PDF") | Trabajador, encargado, Inspección | Entregar con la nómina ([ET 12.4.c](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12), [35.5](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35)) |
| **Todos los fichajes** de un mes | CSV (se abre en Excel) | Encargado, Inspección | Revisión, Inspección ([proyecto RD art. 6.4](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf)) |
| **Correcciones** de un mes | CSV | Encargado, Inspección | Ver todos los cambios y discrepancias |

El CSV incluye la huella de cada registro, para poder comprobar después que el fichero coincide con la base de datos.

---

## Cómo probar la POC

Al abrir la web por primera vez se cargan **datos ficticios** de un bar de prueba con casos difíciles a propósito:

| Nombre | Perfil | Jornada | PIN | Qué tiene para probar |
| --- | --- | --- | --- | --- |
| **Ana** | Encargada | Completa, 40 h | `1111` | Una corrección de Luis pendiente de revisar y un día largo sin pausa |
| **Luis** | Trabajador | Completa, 40 h | `2222` | Turnos partidos, cierres pasada la medianoche, horas extra |
| **Marta** | Trabajadora | Parcial, 20 h | `3333` | Horas complementarias y una corrección del encargado pendiente de responder |
| **Inspección** | Inspección | — | `9999` | Solo lectura, exportar y verificar integridad |

### Pruebas sugeridas

1. Entra como **Luis** y ficha **Entrar**, **Pausa**, **Volver**, **Salir**. Mira cómo cambia el botón.
2. Entra como **Marta**: tiene una corrección del encargado pendiente. Recházala escribiendo una discrepancia.
3. Entra como **Ana**: verás el rechazo de Marta. Aplícala igualmente y comprueba que la discrepancia sigue visible.
4. Como **Ana**, revisa los **avisos** (descansos de menos de 12 horas, jornadas largas).
5. Entra como **Inspección**: exporta el mes en CSV, abre el resumen mensual de Luis e imprímelo a PDF, y pulsa **Verificar integridad**.
6. Para empezar de cero: botón **Reiniciar demo** abajo del todo.

---

## Qué no hace todavía (fase 2, con Supabase)

- Hora del **servidor** en lugar de la del dispositivo.
- Base de datos que **impide** modificar y borrar (no solo lo detecta).
- Usuarios reales con contraseña o enlace por correo.
- Copias de seguridad diarias y **archivo mensual inmutable de 4 años** en Cloud Storage.
- Código QR rotativo para fichar desde el móvil.
- Ajuste del cómputo de horas al **convenio colectivo** real.
- Perfil de **representantes de los trabajadores** (solo si el bar los tiene).
