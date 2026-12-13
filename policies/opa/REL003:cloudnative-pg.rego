package main

import rego.v1

# ──────────────────────────────────────────────────────────────────────────────
# REL003 — CNPG ScheduledBackup must set spec.immediate: true
#
# Without spec.immediate, a ScheduledBackup waits for its first schedule tick
# (up to a week for @weekly) before taking any backup, leaving a brand-new
# database without a base backup in the meantime (incident 2026-11-12, issue #1650).
#
# Relies on resources from the companion SEC001:kubernetes policy (same package),
# which handles both single-file and --combine conftest modes.
# ──────────────────────────────────────────────────────────────────────────────

is_cnpg_scheduled_backup(res) if {
    res.kind == "ScheduledBackup"
    res.apiVersion == "postgresql.cnpg.io/v1"
}

deny contains msg if {
    some res in resources
    is_cnpg_scheduled_backup(res)
    object.get(res.spec, "immediate", false) != true
    ns := object.get(res.metadata, "namespace", "<no namespace in manifest>")
    msg := sprintf("REL003: CNPG ScheduledBackup %q in namespace %q must set spec.immediate: true (otherwise the first backup waits for the first schedule tick)", [res.metadata.name, ns])
}
