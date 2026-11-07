variable "project_id" {
  description = "Google Cloud project that holds the archive."
  type        = string
}

variable "region" {
  description = "Bucket location. Madrid keeps the data in Spain."
  type        = string
  default     = "europe-southwest1"
}

variable "bucket_name" {
  description = "Globally unique bucket name, e.g. punchclock-archive-<bar>."
  type        = string
}

variable "retention_years" {
  description = "Workers' Statute art. 34.9 requires 4 years."
  type        = number
  default     = 4
}

variable "lock_retention" {
  description = <<-EOT
    Locks the retention policy. IRREVERSIBLE: once locked, nobody (not even the
    project owner) can shorten it or delete objects before they are 4 years old,
    and the bucket cannot be deleted while it holds them. Test with false first.
  EOT
  type        = bool
  default     = false
}

variable "github_repository" {
  description = "Repository allowed to upload, as owner/name."
  type        = string
  default     = "serbenda/punchclock"
}
