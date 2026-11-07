# Seguridad

## Cómo avisar de una vulnerabilidad

No abras una incidencia pública. Usa el **[aviso privado de vulnerabilidades](https://github.com/serbenda/punchclock/security/advisories/new)** de GitHub, con los pasos para reproducirla. Tendrás respuesta en menos de una semana.

## Qué nos interesa especialmente

- Leer o cambiar registros de otra persona o de otra empresa.
- Modificar o borrar registros sin que lo detecte la verificación de integridad.
- Fichar como otra persona, o saltarse el bloqueo del PIN, el código QR o el doble factor.
- Que la cuenta de la Inspección acceda sin un permiso vigente.
- Crear cuentas, cambiar perfiles o generar enlaces de alta sin ser encargado.

## Notas de diseño

- Todas las reglas las hace cumplir la base de datos (`supabase/migrations/`), no el navegador.
- Los PIN se guardan cifrados con bcrypt en una tabla que ningún rol de la API puede leer.
- La clave `service_role` solo existe dentro de la función de servidor `admin-accounts`, que antes comprueba que quien llama es encargado de esa empresa.
- Solo hay dos claves públicas por diseño: la URL del proyecto de Supabase y su clave *publishable*. La seguridad por filas limita lo que permiten.
