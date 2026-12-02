# Registro de jornada: qué dice la ley y cómo lo cumple la app *jornada*

> **Estado a 7 de noviembre de 2026.** Esta guía explica la normativa española sobre el registro de jornada (los "fichajes") y, para cada punto, qué hace la aplicación para cumplirlo.
>
> No es asesoramiento jurídico. Antes de usar *jornada* como registro oficial de una empresa, conviene que lo revise una gestoría o un abogado laboralista.

## Cómo leer esta guía

Cada punto de la ley sigue siempre el mismo formato:

- **📜 La ley dice:** el texto oficial, copiado literalmente. El título de cada apartado es un enlace al BOE (o a la fuente oficial) para que puedas leerlo entero.
- **💬 En sencillo:** qué significa en la práctica, sin lenguaje jurídico.
- **⚙️ En la app:** qué hace *jornada* (la app; en inglés, *punchclock*) para cumplirlo y en qué parte del código está.

Hay dos tipos de normas y conviene no mezclarlas:

| Tipo | Qué es | ¿Obliga hoy? |
| --- | --- | --- |
| ✅ **Vigente** | Ley publicada en el BOE y en vigor | **Sí** |
| 🕓 **En tramitación** | Proyecto de real decreto del Ministerio de Trabajo | **No.** Lo usamos como guía de diseño para no tener que rehacer la app cuando se apruebe |

---

## Resumen en un minuto

| # | Qué hay que hacer | Norma | ¿Obliga hoy? |
| --- | --- | --- | --- |
| 1 | Registrar cada día la hora de entrada y de salida de cada trabajador | [Art. 34.9 ET](#11-artículo-349-del-estatuto-de-los-trabajadores--el-registro-diario) | ✅ Sí |
| 2 | Guardar los registros 4 años | [Art. 34.9 ET](#11-artículo-349-del-estatuto-de-los-trabajadores--el-registro-diario) | ✅ Sí |
| 3 | Que los puedan consultar el trabajador, sus representantes y la Inspección | [Art. 34.9 ET](#11-artículo-349-del-estatuto-de-los-trabajadores--el-registro-diario) | ✅ Sí |
| 4 | Tiempo parcial: total mensual y copia con la nómina | [Art. 12.4.c ET](#12-artículo-124c-del-estatuto--trabajadores-a-tiempo-parcial) | ✅ Sí |
| 5 | Horas extra: total y copia con la nómina | [Art. 35.5 ET](#13-artículo-355-del-estatuto--horas-extraordinarias) | ✅ Sí |
| 6 | Tratar los datos personales con cuidado (mínimos, seguros, informando) | [RGPD y LOPDGDD](#2-protección-de-datos) | ✅ Sí |
| 7 | Registro **solo digital**, inalterable, con pausas y acceso remoto de la Inspección | [Proyecto de RD](#3-lo-que-viene-proyecto-de-real-decreto-de-registro-de-jornada) | 🕓 No (aún) |

Si no se registra la jornada: **multa de 751 a 7.500 €** ([LISOS](#15-lisos--las-multas)).

---

## 1. Lo que obliga hoy

### 1.1 [Artículo 34.9 del Estatuto de los Trabajadores](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) — el registro diario

✅ **Vigente desde el 12 de mayo de 2019.** Es la norma central. Tiene tres párrafos y cada uno impone una obligación distinta.

#### Párrafo 1 · Qué hay que registrar

> **📜 La ley dice:**
> «La empresa garantizará el registro diario de jornada, que deberá incluir el horario concreto de inicio y finalización de la jornada de trabajo de cada persona trabajadora, sin perjuicio de la flexibilidad horaria que se establece en este artículo.»

**💬 En sencillo:** todos los días, por cada trabajador, tiene que quedar apuntado **a qué hora empezó y a qué hora terminó**. No vale con apuntar "8 horas": hacen falta las horas concretas. Y la responsable es la empresa ("garantizará"), aunque fiche el trabajador.

**⚙️ En la app:** cada trabajador pulsa **Entrar** y **Salir**. Cada pulsación se guarda como un evento con la hora exacta. Ver `js/ledger.js` (registro de eventos) y `js/timesheet.js` (cómo se convierten los eventos en jornadas).

#### Párrafo 2 · Cómo se organiza

> **📜 La ley dice:**
> «Mediante negociación colectiva o acuerdo de empresa o, en su defecto, decisión del empresario previa consulta con los representantes legales de los trabajadores en la empresa, se organizará y documentará este registro de jornada.»

**💬 En sencillo:** la empresa tiene que dejar **por escrito cómo se ficha** (con qué sistema, quién corrige errores, etc.). Si hay convenio o acuerdo, se sigue eso; si no, decide la empresa, pero consultando antes a los representantes de los trabajadores (si los hay).

**⚙️ En la app:** la app no puede hacer esto por la empresa: es un documento. Lo que sí hace es que el procedimiento sea siempre el mismo y quede reflejado en la propia app. Ver [Qué no resuelve la app](#5-lo-que-la-app-no-resuelve-sola).

#### Párrafo 3 · Cuánto tiempo y quién lo ve

> **📜 La ley dice:**
> «La empresa conservará los registros a que se refiere este precepto durante cuatro años y permanecerán a disposición de las personas trabajadoras, de sus representantes legales y de la Inspección de Trabajo y Seguridad Social.»

**💬 En sencillo:** hay que **guardar los fichajes 4 años**, y durante ese tiempo tienen que poder verlos **tres personas o grupos**: el propio trabajador, sus representantes (comité o delegados, si existen) y la Inspección de Trabajo. **Nadie más.**

**⚙️ En la app:**
- **4 años:** los fichajes no se pueden borrar desde la app: la base de datos lo impide (`supabase/migrations/`). El archivo mensual en un almacenamiento con bloqueo de 4 años ([archivo.md](archivo.md)) está preparado pero **aún sin activar** (riesgo R-001), y el borrado al pasar los 4 años está pendiente.
- **Quién lo ve:** el **trabajador** ve solo lo suyo; el **encargado** ve todo y corrige; la **Inspección** ve todo en solo lectura y puede exportar, mientras el encargado le da acceso. Cada acceso queda registrado. Ver `js/roles.js` y las reglas de seguridad por filas de la base de datos.

---

### 1.2 [Artículo 12.4.c del Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12) — trabajadores a tiempo parcial

✅ **Vigente.** Muy importante en hostelería, donde hay muchos contratos de pocas horas.

> **📜 La ley dice:**
> «Los trabajadores a tiempo parcial no podrán realizar horas extraordinarias, salvo en los supuestos a los que se refiere el artículo 35.3. [...] A estos efectos, la jornada de los trabajadores a tiempo parcial se registrará día a día y se totalizará mensualmente, entregando copia al trabajador, junto con el recibo de salarios, del resumen de todas las horas realizadas en cada mes, tanto las ordinarias como las complementarias a que se refiere el apartado 5.
> El empresario deberá conservar los resúmenes mensuales de los registros de jornada durante un periodo mínimo de cuatro años.
> En caso de incumplimiento de las referidas obligaciones de registro, el contrato se presumirá celebrado a jornada completa, salvo prueba en contrario que acredite el carácter parcial de los servicios.»

**💬 En sencillo:**
1. Un trabajador a tiempo parcial **no puede hacer horas extra** (solo en emergencias). Si trabaja más de lo pactado, son **horas complementarias**, que tienen que estar pactadas.
2. Cada mes hay que **sumar sus horas** y **darle una copia del resumen con la nómina**.
3. Ese resumen mensual también se guarda **4 años**.
4. ⚠️ **Lo más peligroso:** si no hay registro, se supone que el contrato era **a jornada completa**. Es decir, el trabajador podría reclamar el sueldo de jornada completa.

**⚙️ En la app:** cada trabajador tiene en su ficha si es a tiempo completo o parcial y cuántas horas tiene pactadas. La app calcula el total mensual y separa las horas **ordinarias** de las **complementarias** (parcial) o **extra** (completa). Genera el **resumen mensual** imprimible para entregar con la nómina. Ver `js/timesheet.js` y `js/export.js`.

---

### 1.3 [Artículo 35.5 del Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35) — horas extraordinarias

✅ **Vigente.**

> **📜 La ley dice:**
> «A efectos del cómputo de horas extraordinarias, la jornada de cada trabajador se registrará día a día y se totalizará en el periodo fijado para el abono de las retribuciones, entregando copia del resumen al trabajador en el recibo correspondiente.»

**💬 En sencillo:** para saber si alguien ha hecho horas extra, hay que **registrar su jornada cada día**, **sumarla en cada periodo de pago** (normalmente el mes) y **darle el resumen con la nómina**. Es lo mismo que el tiempo parcial, pero para los de jornada completa.

**⚙️ En la app:** el mismo resumen mensual sirve para los dos casos. Si las horas del mes superan las pactadas en un contrato a jornada completa, la diferencia aparece como **horas extra**. Ver `js/timesheet.js`.

---

### 1.4 [Real Decreto-ley 8/2019, de 8 de marzo](https://www.boe.es/buscar/doc.php?id=BOE-A-2019-3481) — el origen

✅ **Vigente.** Es la norma que **añadió** el apartado 9 al artículo 34 del Estatuto (el registro diario para todos). Antes de 2019 solo había que registrar a los de tiempo parcial y las horas extra. Entró en vigor el **12 de mayo de 2019**.

**💬 En sencillo:** no hace falta leerla para cumplir; lo que importa es el artículo 34.9 que creó. Sirve para saber desde cuándo es obligatorio.

---

### 1.5 [LISOS](https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060#a7) — las multas

✅ **Vigente.** La Ley sobre Infracciones y Sanciones en el Orden Social dice qué pasa si no se cumple.

> **📜 La ley dice** ([artículo 7.5](https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060#a7), infracciones graves):
> «La transgresión de las normas y los límites legales o pactados en materia de jornada, trabajo nocturno, horas extraordinarias, horas complementarias, descansos, vacaciones, permisos, registro de jornada y, en general, el tiempo de trabajo a que se refieren los artículos 12, 23 y 34 a 38 del Estatuto de los Trabajadores.»

> **📜 La ley dice** ([artículo 40.1.b](https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060#a40), cuantías de las graves):
> Grado mínimo, de 751 a 1.500 euros; grado medio, de 1.501 a 3.750 euros; grado máximo, de 3.751 a 7.500 euros.

**💬 En sencillo:** no llevar el registro, o llevarlo mal, es una **infracción grave**: entre **751 y 7.500 €**. Además, si la Inspección descubre horas extra sin pagar ni cotizar, puede sancionar aparte por eso.

**⚙️ En la app:** la app no evita multas por sí sola, pero hace que el registro sea **completo** (todos los días, todos los trabajadores), **fiable** (no se puede manipular) y **fácil de enseñar** a la Inspección (exportación en un clic).

---

### 1.6 [Sentencia del Tribunal de Justicia de la UE, asunto C-55/18 (14 de mayo de 2019)](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:62018CJ0055) — por qué el registro debe ser fiable

✅ **Criterio vinculante.** Es la sentencia europea (caso CCOO contra Deutsche Bank) que obligó a España a exigir el registro diario. Dijo que los países deben obligar a las empresas a tener un sistema de registro **objetivo, fiable y accesible**.

**💬 En sencillo:** no vale cualquier registro. Tiene que reflejar la realidad, no poder falsearse fácilmente y poder consultarse. Estas tres palabras son la base del real decreto que viene (ver [apartado 3](#3-lo-que-viene-proyecto-de-real-decreto-de-registro-de-jornada)).

**⚙️ En la app:**
- **Objetivo:** la hora la pone el sistema, no la persona que ficha.
- **Fiable:** nada se borra ni se modifica; las correcciones quedan como un registro nuevo, y una cadena de huellas digitales (hash) delata cualquier manipulación. Ver `js/ledger.js`.
- **Accesible:** cada perfil puede consultarlo en cualquier momento.

---

### 1.7 [Artículo 34.3 y 34.4 del Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) — descansos (los usa la app para avisar)

✅ **Vigente.** No tratan del registro, pero el registro es lo que permite comprobar si se cumplen.

> **📜 La ley dice** (34.3):
> «Entre el final de una jornada y el comienzo de la siguiente mediarán, como mínimo, doce horas.
> El número de horas ordinarias de trabajo efectivo no podrá ser superior a nueve diarias, salvo que por convenio colectivo o, en su defecto, acuerdo entre la empresa y los representantes de los trabajadores, se establezca otra distribución del tiempo de trabajo diario, respetando en todo caso el descanso entre jornadas.»

> **📜 La ley dice** (34.4):
> «Siempre que la duración de la jornada diaria continuada exceda de seis horas, deberá establecerse un período de descanso durante la misma de duración no inferior a quince minutos.»

**💬 En sencillo:**
- Entre salir un día y entrar al siguiente tienen que pasar **al menos 12 horas**.
- Como norma general, **máximo 9 horas ordinarias al día** (el convenio puede repartirlo de otra forma).
- Si se trabajan **más de 6 horas seguidas**, hay derecho a **una pausa de al menos 15 minutos**.

En hostelería, el convenio colectivo y las normas de jornadas especiales pueden ajustar algunas de estas reglas: hay que comprobarlo con la gestoría.

**⚙️ En la app:** la app **no bloquea** a nadie, pero **avisa** al encargado cuando detecta un descanso entre jornadas de menos de 12 horas, un día de más de 9 horas o más de 6 horas seguidas sin pausa. Ver `js/timesheet.js` (función `findWarnings`).

---

## 2. Protección de datos

Los fichajes son **datos personales**: dicen quién trabaja, cuándo y cuánto. Por eso también se aplica la normativa de protección de datos.

### 2.1 [RGPD, artículo 5.1.c](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679) — minimización de datos

✅ **Vigente** (Reglamento europeo, se aplica directamente en España).

> **📜 La ley dice:** los datos personales serán «adecuados, pertinentes y limitados a lo necesario en relación con los fines para los que son tratados («minimización de datos»)».

**💬 En sencillo:** solo se guardan los datos **imprescindibles** para fichar. Ni DNI, ni dirección, ni foto, ni ubicación si no hacen falta.

**⚙️ En la app:** de cada trabajador se guarda solo: nombre, perfil, tipo de jornada y horas pactadas. Ver `js/store.js`.

### 2.2 [RGPD, artículo 13](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679) — informar al trabajador

✅ **Vigente.**

**💬 En sencillo:** antes de empezar a fichar, la empresa tiene que **informar por escrito** a cada trabajador de qué datos se recogen, para qué, quién los ve, cuánto tiempo se guardan y qué derechos tiene (acceder, corregir, etc.).

**⚙️ En la app:** es una tarea de la empresa. Hay una [plantilla de información a los trabajadores](plantillas/informacion-trabajadores-rgpd.md) lista para revisar con la gestoría.

### 2.3 [RGPD, artículo 32](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679) — seguridad

✅ **Vigente.**

**💬 En sencillo:** los datos tienen que estar protegidos: que nadie sin permiso pueda verlos, cambiarlos o perderlos.

**⚙️ En la app (versión Supabase):** acceso solo con usuario y contraseña, verificación en dos pasos para encargados, cada perfil ve solo lo que le toca, PIN cifrado que nadie puede leer, bloqueo tras 5 intentos, conexión cifrada (HTTPS), copias diarias, servidores en la UE y registro de accesos. Ver `supabase/migrations/`.

### 2.4 [LOPDGDD, artículo 90](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a90) — geolocalización

✅ **Vigente.**

**💬 En sencillo:** la empresa puede usar la ubicación (GPS) para controlar el trabajo, pero solo dentro de la ley e **informando antes de forma clara** al trabajador. Es delicado y no siempre está justificado.

**⚙️ En la app:** **no usa GPS.** Para comprobar que se ficha en el bar hay una **tablet** en el local (con PIN) y un **código QR** que cambia cada 30 segundos. La empresa puede exigir que solo se fiche así. Ver `js/views/kiosk.js` y [que-hace-la-app.md](que-hace-la-app.md).

### 2.5 [Guía de la AEPD sobre control de presencia biométrico (noviembre de 2023)](https://periscopiofiscalylegal.pwc.es/el-nuevo-criterio-de-la-agencia-sobre-el-tratamiento-de-control-de-presencia-mediante-sistemas-biometricos/)

✅ **Criterio de la Agencia Española de Protección de Datos.** No es una ley, pero es lo que aplica la AEPD al sancionar. Ya ha impuesto una [multa de 365.000 €](https://files.griddo.ecija.com/ecija-resolucion-sancionadora-aedp-abril-24-1.pdf) a una empresa por fichar con datos biométricos.

**💬 En sencillo:** **no se puede fichar con huella dactilar ni con reconocimiento facial** salvo casos muy excepcionales. Es demasiado intrusivo para algo que se puede hacer de otra forma.

**⚙️ En la app:** se ficha con PIN personal (en la tablet) o con el código QR. Nada de biometría.

---

## 3. Lo que viene: proyecto de real decreto de registro de jornada

🕓 **NO ESTÁ EN VIGOR.** Es un [proyecto del Ministerio de Trabajo](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf). A 21 de octubre de 2026 no se había aprobado en Consejo de Ministros ni publicado en el BOE ([seguimiento](https://rankaas.com/guides/registro-horario-digital-obligatorio)). El Consejo de Estado emitió un dictamen desfavorable en marzo de 2026 y el texto se ha reescrito, así que **puede cambiar**.

Lo usamos porque es la mejor pista de cómo será la obligación. Si la app ya lo cumple, el día que se apruebe no habrá que rehacerla. El texto prevé entrar en vigor **20 días después** de publicarse en el BOE.

### 3.1 Artículo 2 · Registro digital, objetivo, fiable y accesible

> **📜 El proyecto dice:**
> «Todas las empresas garantizarán el registro diario de la jornada de trabajo realizada por cada persona trabajadora en su lugar de trabajo, por medios digitales.»
>
> «Se define «fiabilidad» como la cualidad del registro consistente en que sus asientos, una vez practicados, no puedan ser modificados sin la autorización de la empresa y de la persona trabajadora y que, en caso de modificaciones, refleje una huella clara e indeleble de los cambios realizados y de su autoría.»

**💬 En sencillo:** se acabaron el papel y el Excel: **solo sistemas digitales**. Y un fichaje no se puede cambiar sin que **estén de acuerdo empresa y trabajador**, y cualquier cambio tiene que **dejar rastro** de qué se cambió y quién lo hizo.

**⚙️ En la app:** los fichajes son de **solo añadir**: nunca se editan ni se borran. Una corrección es un registro nuevo que dice "este fichaje queda sustituido por este otro", con autor, motivo y fecha. Ver `js/ledger.js` y `js/corrections.js`.

### 3.2 Artículo 3 · Contenido mínimo

> **📜 El proyecto dice:** el sistema permitirá, como mínimo, registrar:
> «a) Identificación de la persona trabajadora que realiza el asiento [...]
> b) Identificación del régimen de jornada, a tiempo completo o a tiempo parcial, con indicación del horario de trabajo, y en su caso, el porcentaje de parcialidad.
> c) Horario concreto de inicio y finalización de cada jornada de trabajo, con indicación de la hora y el minuto en el que se producen.
> d) Horario concreto de inicio y finalización de cada pausa, dentro de la jornada, que no tenga la consideración de tiempo de trabajo efectivo [...]
> e) Jornada diaria, o parte de la misma, que se desarrolla en modo presencial o a distancia.
> f) Identificación, en su caso, dentro de cada jornada, de la naturaleza ordinaria, extraordinaria o complementaria de las horas trabajadas. [...]
> j) Totalización diaria y mensual de la jornada realizada.
> k) Identificación, autorizaciones y autoría de todas las modificaciones operadas sobre los asientos.»

(Las letras g, h e i se refieren a tiempos de espera, desconexión digital y medidas de conciliación; ver el texto completo.)

**💬 En sencillo:** además de entrada y salida, habrá que apuntar **las pausas** (por ejemplo, el descanso entre comida y cena), **si es presencial o a distancia**, **qué tipo de horas** son, **los totales del día y del mes**, y **todas las correcciones** con su autor.

**⚙️ En la app:**

| Dato del proyecto | Cómo lo guarda la app |
| --- | --- |
| a) Quién ficha | Cada evento lleva el identificador del trabajador |
| b) Régimen de jornada | Ficha del trabajador: completa o parcial y horas semanales |
| c) Inicio y fin | Eventos **Entrar** y **Salir** con hora y minuto |
| d) Pausas | Eventos **Pausa** y **Volver** |
| e) Presencial o a distancia | En un bar todo es presencial; queda como dato fijo del evento |
| f) Tipo de hora | Calculado: ordinaria, extra o complementaria |
| j) Totales | Calculados por día y por mes |
| k) Modificaciones | Tabla de correcciones con autor, motivo y aceptación |

### 3.3 Artículo 4 · Cómo se ficha y cómo se corrige

> **📜 El proyecto dice:**
> «a) Cada asiento deberá practicarse de forma libre, personal, directa e inmediata al comenzar y al finalizar cada situación de obligatorio registro [...]
> b) Cualquier modificación de los asientos practicados deberá efectuarse con la autorización de la empresa y de la persona trabajadora afectada. En caso de discrepancia respecto del objeto de la modificación o de su contenido, deberá informarse a la representación legal de las personas trabajadoras. En ausencia de acuerdo, la empresa reflejará en el registro la modificación y la persona trabajadora su discrepancia.
> [...]
> d) En caso de incidencia técnica, debidamente motivada y justificada, que imposibilite temporal y excepcionalmente registrar la jornada por medios digitales, ésta se realizará por otro medio, debiendo a posterior y en cuanto sea posible, pasar los asientos registrados a soporte digital. [...]
> e) La empresa garantizará que el registro no se ubique en zonas de acceso público ni encontrarse accesible a personas distintas de las que deban realizar cada asiento.
> f) La empresa debe asegurar la conservación de los asientos realizados durante cuatro años.»

**💬 En sencillo:**
- **a)** Cada uno ficha **por sí mismo** y **en el momento** de entrar o salir. No vale rellenarlo al final del día ni que fiche un compañero.
- **b)** Para corregir hace falta **el acuerdo de los dos**. Si no se ponen de acuerdo, el cambio de la empresa se aplica, pero **el trabajador deja escrita su discrepancia** al lado.
- **d)** Si se cae internet o falla el sistema, se apunta como se pueda y **después se pasa a digital**, explicando qué pasó.
- **e)** El sistema **no puede estar a la vista del público** ni al alcance de quien no tenga que usarlo. Por eso la app **no puede ser una web abierta**.
- **f)** Guardar **4 años**.

**⚙️ En la app:**
- **a)** Cada trabajador ficha con su propio PIN y la hora la pone el **servidor**, no el dispositivo.
- **b)** Flujo de correcciones: una persona **propone**, la otra **acepta** o **rechaza con su discrepancia**. Si el encargado la aplica sin acuerdo, la discrepancia queda visible. Ver `js/corrections.js`.
  En cuanto un trabajador rechaza una corrección del encargado, **los representantes la ven** en su apartado **Desacuerdos de la plantilla**, y el registro de accesos apunta que se les ha informado (`supabase/migrations/004_representatives.sql`).
- **d)** El encargado puede registrar una **incidencia** (un fichaje hecho a posteriori, marcado como tal y con motivo).
- **e)** Todo requiere iniciar sesión.

### 3.4 Artículo 5 · Requisitos técnicos

> **📜 El proyecto dice:**
> «1. Las empresas podrán adoptar un sistema de registro que cumpla con los requisitos técnicos que se establezcan en las disposiciones de desarrollo o, bien optar, por otro alternativo siempre que se garanticen los principios y requisitos exigidos en los artículos 2 y 3.
> 2. En caso de optar por un sistema alternativo, deberá contar con un informe elaborado por un técnico competente que justifique la adopción de dicho sistema en función de las características de la empresa.»

**💬 En sencillo:** el Ministerio publicará después una **norma técnica** con los requisitos exactos. Si un sistema no sigue esa norma (por ejemplo, una app hecha a medida), necesitará **un informe de un técnico** que explique por qué cumple igualmente.

**⚙️ En la app:** ⚠️ **punto abierto.** Cuando se publique la norma técnica habrá que revisar la app contra ella o preparar ese informe. Esta guía, el código comentado y las pruebas automáticas (`tests/`) sirven de base para el informe.

### 3.5 Artículo 6 · Quién puede verlo y en qué formato

> **📜 El proyecto dice:**
> «1. El sistema de registro permitirá que las personas trabajadoras puedan consultar y obtener copia de sus asientos y modificaciones, en cualquier momento y de forma inmediata, al menos, en su lugar de trabajo. Sin perjuicio de lo anterior, la empresa entregará, junto con el recibo de salarios, copia del resumen correspondiente al periodo fijado para el abono de las retribuciones.
> 2. El sistema de registro permitirá que la representación legal de las personas trabajadoras pueda consultar y obtener copia de todos asientos y modificaciones, en cualquier momento y de forma inmediata, en el centro de trabajo. [...]
> 3. El sistema de registro deberá permitir el acceso de la Inspección de Trabajo y Seguridad Social en cualquier momento y de forma inmediata, de manera remota y presencial en los centros de trabajo.
> 4. La información del registro y sus copias deberán figurar en un formato tratable, legible y compatible con los formatos y sistemas de uso generalizado. [...]»

**💬 En sencillo:**
- El **trabajador** puede ver y descargar sus fichajes **cuando quiera**, y recibe el resumen con cada nómina.
- Los **representantes** pueden ver todo (sin datos personales innecesarios, como el DNI o la dirección).
- La **Inspección** tiene que poder entrar **en cualquier momento**, también **a distancia** (por internet).
- Todo debe poder sacarse en un **formato normal** que se abra en cualquier ordenador (CSV, PDF).

**⚙️ En la app:**
- **Trabajador:** ve y descarga lo suyo, y confirma el resumen de cada nómina.
- **Representante de la plantilla** (comité de empresa o delegado de personal): ve **todos los fichajes y todas las correcciones**, en cualquier momento y sin fecha de caducidad, puede exportarlos y verificar que nadie los ha tocado. **No ve** ausencias (incluyen bajas médicas, que son datos de salud), acuses de nómina ni el registro de accesos, porque no forman parte del registro de jornada.
- **Inspección:** solo lectura, cuando el encargado le da acceso.
- **Formatos:** exportar a **CSV** (se abre en Excel) e **imprimir/guardar en PDF** el resumen mensual. Ver `js/export.js`.

### 3.6 Artículo 7 · El protocolo

> **📜 El proyecto dice:**
> «1. La empresa, previa información y consulta de la representación legal de las personas trabajadoras, elaborará un protocolo de organización y documentación del registro de jornada. en el que se concretará, como mínimo:
> a) El procedimiento para practicar los asientos y sus modificaciones.
> b) La información que debe quedar reflejada en dichos asientos, teniendo en cuenta que los datos personales sean los imprescindibles para la finalidad del registro.
> c) Un sistema de evaluación periódica del funcionamiento del registro [...]
> 2. La empresa garantizará que todas las personas trabajadoras que deban acceder al registro o realizar asientos cuenten con formación e información adecuadas [...]. El tiempo dedicado a esta formación e información será considerado como tiempo de trabajo a todos los efectos [...]»

**💬 En sencillo:** la empresa tendrá que escribir un **documento interno** que explique cómo se ficha, cómo se corrige, qué datos se guardan y cada cuánto se revisa que todo funciona. Y **enseñar a la plantilla** a usar el sistema, dentro de su horario de trabajo.

**⚙️ En la app:** hay una [plantilla de protocolo](plantillas/protocolo-registro-jornada.md) basada en cómo funciona la app, lista para revisar con la gestoría.

---

## 4. Tabla resumen: cada requisito y dónde está en la app

| Requisito | Norma | Estado | Dónde está en la app |
| --- | --- | --- | --- |
| Hora de entrada y salida cada día | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) | ✅ | `js/ledger.js`, `js/timesheet.js` |
| Conservar 4 años | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) | ⚠️ | Nada se borra (`supabase/migrations/`); archivo de 4 años pendiente de activar ([archivo.md](archivo.md)) |
| Acceso de trabajador, representantes e Inspección | [ET 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) | ✅ | `js/roles.js`, seguridad por filas |
| Total mensual y copia con la nómina (parcial) | [ET 12.4.c](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12) | ✅ | `js/timesheet.js`, `js/export.js` |
| Total y copia con la nómina (horas extra) | [ET 35.5](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35) | ✅ | `js/timesheet.js`, `js/export.js` |
| Datos mínimos | [RGPD 5.1.c](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679) | ✅ | `js/store.js` |
| Sin biometría ni GPS | [AEPD](https://periscopiofiscalylegal.pwc.es/el-nuevo-criterio-de-la-agencia-sobre-el-tratamiento-de-control-de-presencia-mediante-sistemas-biometricos/), [LOPDGDD 90](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a90) | ✅ | PIN en la tablet y QR rotativo |
| Seguridad de los datos | [RGPD 32](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679) | ✅ | Dos pasos para encargados, PIN cifrado, registro de accesos |
| Hora objetiva | [TJUE C-55/18](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:62018CJ0055) | ✅ | La pone el servidor |
| Prueba frente a terceros | [TJUE C-55/18](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:62018CJ0055) | ✅ | Sello de tiempo diario ([archivo.md](archivo.md)) |
| Solo digital | Proyecto RD art. 2 | 🕓 | Toda la app |
| Inalterable, con rastro | Proyecto RD art. 2 | 🕓 | `js/ledger.js` (hash encadenado) |
| Pausas | Proyecto RD art. 3.d | 🕓 | Eventos Pausa / Volver |
| Tipo de hora | Proyecto RD art. 3.f | 🕓 | `js/timesheet.js` |
| Correcciones con acuerdo o discrepancia | Proyecto RD art. 4.b | 🕓 | `js/corrections.js` |
| Informar a los representantes de los desacuerdos | Proyecto RD art. 4.b | 🕓 | Apartado *Desacuerdos de la plantilla* y registro de accesos |
| Incidencias técnicas | Proyecto RD art. 4.d | 🕓 | Cola sin conexión (`js/offline.js`) y correcciones de incidencia |
| No accesible al público | Proyecto RD art. 4.e | 🕓 | Inicio de sesión obligatorio |
| Consulta y copia por los representantes | Proyecto RD art. 6.2 | 🕓 | Perfil Representante de la plantilla |
| Acceso remoto de la Inspección | Proyecto RD art. 6.3 | 🕓 | Perfil Inspección, acceso bajo demanda con caducidad |
| Formato exportable | Proyecto RD art. 6.4 | 🕓 | `js/export.js` (CSV y PDF) |
| Registro de ausencias | ET 12.4.c y 35.5 (totales correctos) | ✅ | Pestaña Ausencias |
| Resumen con la nómina, con acuse | ET 12.4.c y 35.5 | ✅ | `js/receipts.js` |
| Protocolo escrito | Proyecto RD art. 7 | 🕓 | [Plantilla](plantillas/protocolo-registro-jornada.md) |

---

## 5. Lo que la app no resuelve sola

Hay obligaciones que son de la empresa, no del software:

- [ ] **Documento interno** de cómo se ficha (ET 34.9 párrafo 2; proyecto RD art. 7). [Plantilla](plantillas/protocolo-registro-jornada.md).
- [ ] **Informar por escrito** a cada trabajador sobre sus datos (RGPD art. 13). [Plantilla](plantillas/informacion-trabajadores-rgpd.md).
- [ ] **Registro de actividades de tratamiento** (RGPD art. 30). [Plantilla](plantillas/registro-actividades-tratamiento.md).
- [ ] **Revisar el convenio colectivo** de hostelería aplicable: puede fijar pausas, descansos y cómputo de jornada.
- [ ] **Consultar a los representantes** de los trabajadores, si los hay.
- [ ] **Contrato de encargado del tratamiento** (RGPD art. 28) entre el prestador de la app y el bar, con la lista de subencargados (Supabase, Google Cloud, GitHub), y aceptación de los DPA de esos proveedores.
- [ ] **Revisión por la gestoría** antes de usar la app como registro oficial.
- [ ] **Supabase en plan Pro** (copias diarias, sin pausas) y el **archivo de 4 años** activado ([archivo.md](archivo.md)).
- [ ] Cuando se apruebe el real decreto: **revisar la app** contra la norma técnica o preparar el **informe del técnico** (proyecto RD art. 5).

---

## Fuentes oficiales

- [Estatuto de los Trabajadores (texto consolidado, BOE)](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430) — artículos [12](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12), [34](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) y [35](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35)
- [Real Decreto-ley 8/2019 (BOE)](https://www.boe.es/buscar/doc.php?id=BOE-A-2019-3481)
- [Ley sobre Infracciones y Sanciones en el Orden Social (LISOS, BOE)](https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060) — artículos [7](https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060#a7) y [40](https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060#a40)
- [Ley Orgánica 3/2018 de Protección de Datos (LOPDGDD, BOE)](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673) — artículo [90](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a90)
- [Reglamento General de Protección de Datos (RGPD, EUR-Lex)](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679)
- [Sentencia del TJUE C-55/18 (EUR-Lex)](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:62018CJ0055)
- [Proyecto de Real Decreto de registro de jornada (texto del Ministerio de Trabajo)](https://ceoecantabria.es/wp-content/uploads/2025/10/4.-Registro-de-jornada-laboral.pdf)
- [Guía sobre el registro de jornada del Ministerio de Trabajo](https://www.mites.gob.es/ficheros/ministerio/GuiaRegistroJornada.pdf)
- [Estado de tramitación del real decreto, octubre de 2026](https://rankaas.com/guides/registro-horario-digital-obligatorio)
- [Criterio de la AEPD sobre biometría (resumen de PwC)](https://periscopiofiscalylegal.pwc.es/el-nuevo-criterio-de-la-agencia-sobre-el-tratamiento-de-control-de-presencia-mediante-sistemas-biometricos/)
