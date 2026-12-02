# Registro de actividades de tratamiento: registro de jornada

> Borrador para revisar con la gestoría. Artículo 30 del RGPD.

| Campo | Contenido |
| --- | --- |
| Responsable | [NOMBRE DE LA EMPRESA], CIF [CIF], [DIRECCIÓN], [CORREO] |
| Actividad | Registro diario de jornada de la plantilla |
| Finalidad | Cumplir la obligación de registrar la jornada, calcular horas ordinarias, extraordinarias y complementarias, y entregar el resumen mensual |
| Base jurídica | Obligación legal (art. 6.1.c RGPD; arts. 12.4.c, 34.9 y 35.5 del Estatuto de los Trabajadores) |
| Personas afectadas | Personas trabajadoras de la empresa |
| Categorías de datos | Identificación (nombre), datos del contrato (tipo de jornada y horas), fichajes con fecha y hora, correcciones, ausencias (incluida la baja por incapacidad temporal, sin diagnóstico), recepción de resúmenes, registro de accesos, IP y horas de inicio de sesión |
| Categorías especiales | Datos de salud: solo el hecho de estar de baja (incapacidad temporal), sin diagnóstico. Base: art. 9.2.b RGPD y art. 9 LOPDGDD [⚖️ confirmar]. La representación de la plantilla no ve las ausencias. No se usan datos biométricos ni de ubicación. |
| Destinatarios | Inspección de Trabajo y Seguridad Social; [representación legal de las personas trabajadoras]; [gestoría, para las nóminas] |
| Encargados del tratamiento | [PRESTADOR DE LA APLICACIÓN], con contrato art. 28 RGPD; subencargados: Supabase Inc. (base de datos, UE: Fráncfort); Google Cloud (archivo, UE: Madrid); GitHub (alojamiento de la web, que registra la IP de quien la visita, y ejecución del archivo mensual, que pasa los registros del mes por sus servidores) |
| Transferencias internacionales | Posible acceso desde EE. UU. de Supabase Inc., Google LLC y GitHub (Microsoft): [Marco de Privacidad de Datos UE-EE. UU. / cláusulas contractuales tipo de cada proveedor] [⚖️ confirmar] |
| Plazo de conservación | 4 años desde cada registro (más si hay una inspección o un litigio abierto); después se eliminan [borrado automático pendiente en la aplicación]. Registro de accesos e intentos de PIN: [plazo a fijar] |
| Medidas de seguridad | Acceso con usuario y contraseña; verificación en dos pasos para encargados; permisos por fila (cada persona ve solo lo suyo); registros que no se pueden modificar ni borrar; cadena de huellas SHA-256 y sellos de tiempo; cifrado en tránsito (HTTPS) y en reposo; copias diarias; archivo mensual con bloqueo de retención; registro de accesos |
