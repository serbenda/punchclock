# Monthly archive of punchclock records for 4 years.
#
# - Bucket in Madrid with a retention policy: objects cannot be deleted or
#   overwritten until they are 4 years old (optionally locked for good).
# - Lifecycle rule deletes them after 4 years and 30 days (GDPR: not longer
#   than needed).
# - GitHub Actions uploads through Workload Identity Federation: no service
#   account keys anywhere. The uploader can only create objects, never read
#   or delete them.

locals {
  retention_seconds = var.retention_years * 365 * 24 * 60 * 60 + 24 * 60 * 60 # + 1 day for leap years
}

resource "google_storage_bucket" "archive" {
  name                        = var.bucket_name
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  retention_policy {
    retention_period = local.retention_seconds
    is_locked        = var.lock_retention
  }

  lifecycle_rule {
    condition {
      age = var.retention_years * 365 + 30
    }
    action {
      type = "Delete"
    }
  }

  labels = {
    app     = "punchclock"
    purpose = "working-time-records"
  }
}

resource "google_service_account" "uploader" {
  account_id   = "punchclock-archiver"
  display_name = "punchclock monthly archive uploader"
}

resource "google_storage_bucket_iam_member" "uploader_create_only" {
  bucket = google_storage_bucket.archive.name
  role   = "roles/storage.objectCreator"
  member = "serviceAccount:${google_service_account.uploader.email}"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "punchclock-github"
  display_name              = "punchclock GitHub Actions"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub OIDC"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  # Only workflows from this repository, on main, can use it.
  attribute_condition = "assertion.repository == '${var.github_repository}' && assertion.ref == 'refs/heads/main'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "github_impersonation" {
  service_account_id = google_service_account.uploader.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repository}"
}
