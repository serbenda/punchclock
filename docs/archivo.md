# Archivo de 4 años y sello de tiempo

Dos tareas automáticas, en [`.github/workflows/archive.yml`](../.github/workflows/archive.yml):

| Tarea | Cuándo | Qué hace | Por qué |
| --- | --- | --- | --- |
| **Archivo mensual** | Día 2 de cada mes | Exporta los registros del mes anterior a CSV, con sus huellas (SHA-256), y los sube a un bucket de Cloud Storage en Madrid que no deja borrarlos durante 4 años | [ET art. 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34): conservar 4 años |
| **Sello de tiempo** | Cada día | Pide a una autoridad de sellado de tiempo (RFC 3161) que selle el último eslabón de cada cadena de huellas | Demuestra ante terceros que el historial ya era así ese día |

Están **desactivadas** hasta que configures lo siguiente.

## 1. Infraestructura (Terraform)

El módulo [`terraform/archive/`](../terraform/archive/) crea:

- Un **bucket** en `europe-southwest1` (Madrid), sin acceso público, con **política de retención de 4 años** y borrado automático pasados 4 años y 30 días.
- Una **cuenta de servicio** que solo puede **crear** archivos: no puede leerlos ni borrarlos.
- **Workload Identity Federation** para que GitHub Actions suba los archivos **sin claves**, y solo desde `main` de este repositorio.

```sh
cd terraform/archive
cp terraform.tfvars.example terraform.tfvars   # rellena project_id y bucket_name
terraform init && terraform plan && terraform apply
```

> ⚠️ **`lock_retention = true` es irreversible.** Con el bloqueo puesto, nadie (ni el propietario del proyecto) puede acortar la retención ni borrar archivos antes de 4 años. Pruébalo primero con `false` y bloquéalo cuando todo funcione.

## 2. Usuario de solo lectura en la base de datos

En el *SQL Editor* de Supabase (cambia la contraseña):

```sql
create role archiver login password '<contraseña-larga>' bypassrls;
grant usage on schema public to archiver;
grant select on public.punches, public.correction_actions, public.absences,
               public.summary_receipts, public.access_log to archiver;
```

La cadena de conexión está en **Connect → Session pooler**, con el usuario `archiver.<referencia-del-proyecto>`.

## 3. GitHub

En *Settings → Secrets and variables → Actions*:

| Tipo | Nombre | Valor |
| --- | --- | --- |
| Secret | `ARCHIVE_DATABASE_URL` | Cadena de conexión del usuario `archiver` |
| Variable | `ARCHIVE_BUCKET` | Salida `bucket` de Terraform |
| Variable | `GCP_WORKLOAD_IDENTITY_PROVIDER` | Salida `workload_identity_provider` |
| Variable | `GCP_SERVICE_ACCOUNT` | Salida `service_account` |
| Variable | `TSA_URL` | Dirección de la autoridad de sellado de tiempo |

## 4. Autoridad de sellado de tiempo

- **Para pruebas** vale cualquier servicio RFC 3161 gratuito.
- **Para el bar**, usa un **prestador cualificado** según el reglamento eIDAS, de la [lista de confianza](https://eidas.ec.europa.eu/efda/tl-browser/) (suelen ser de pago). Un sello cualificado se presume exacto ante cualquier tribunal de la UE.

## 5. Probarlo

En *Actions → Archive and timestamp → Run workflow* puedes lanzar el archivo de un mes concreto.

Para comprobar un archivo descargado:

```sh
sha256sum -c SHA256SUMS                       # los CSV no han cambiado
openssl ts -reply -in response.tsr -text      # fecha y autoridad del sello
```
