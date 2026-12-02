# Pendiente

Lo que falta para usar **jornada** con personas y datos reales. Todo lo que el agente podía hacer solo está
hecho: P04, P05, P06 y P07 están en `main` (PR #13, #14 y #15), con sus migraciones aplicadas en el proyecto de
prueba de Supabase.

Última revisión: 2026-12-02. Cuando cierres algo, márcalo con `[x]` o bórralo.

## 1. Decisiones del propietario para P08 (seguridad)

Con estas dos respuestas el agente hace P08 entera, junto con lo ya decidido para esa fase: un QR más estricto y
la redirección hecha en el servidor.

- [ ] **Verificación en dos pasos para encargados:** ¿obligatoria o voluntaria? Hoy es voluntaria; si está
      activada, se exige al administrar.
- [ ] **Sesión de la tablet:** ¿atada a ese dispositivo, para que no se pueda copiar a otro?

## 2. Antes de meter datos reales

- [ ] **Protección de datos:** contrato de encargado del tratamiento con el bar y revisión por la gestoría de las
      plantillas marcadas con ⚖️ en [`plantillas/`](plantillas/) (riesgo R-007).
- [ ] **Supabase Pro** en una organización a nombre del bar, con un ensayo de restaurar una copia de seguridad
      (R-015).
- [ ] **Correo propio (SMTP)**, para que las invitaciones y los cambios de contraseña lleguen por email (R-010).
- [ ] **Archivo de 4 años (P03):** bucket de Cloud Storage, secretos de GitHub en el entorno `archive` y
      autoridad de sellado de tiempo. Pasos en [`archivo.md`](archivo.md) (R-001, R-013).
- [ ] **Tipografía:** servirla desde la propia web o usar una fuente del sistema (R-016).

## 3. Piloto y reglas de horas

- [ ] **P01, piloto:** configurar en Supabase las URL de inicio de sesión, darte de alta y vincular tu cuenta a la
      empresa de prueba «Bar La Esquina (datos ficticios)» (`scripts/demo-company.sql`) o crear la tuya. Pasos en
      [`puesta-en-marcha.md`](puesta-en-marcha.md).
- [ ] **P02, convenio colectivo:** reglas de horas según el convenio, cuando conteste la gestoría.

## Otros

- [ ] **Auditoría de seguridad completa:** necesita activar los flujos de trabajo dinámicos de Claude Code.

Estado general del proyecto: [STATE.md](STATE.md). Riesgos: [RISKS.md](RISKS.md).
