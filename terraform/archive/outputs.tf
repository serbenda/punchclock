output "bucket" {
  description = "Set as the ARCHIVE_BUCKET repository variable in GitHub."
  value       = google_storage_bucket.archive.name
}

output "service_account" {
  description = "Set as the GCP_SERVICE_ACCOUNT repository variable in GitHub."
  value       = google_service_account.uploader.email
}

output "workload_identity_provider" {
  description = "Set as the GCP_WORKLOAD_IDENTITY_PROVIDER repository variable in GitHub."
  value       = google_iam_workload_identity_pool_provider.github.name
}
