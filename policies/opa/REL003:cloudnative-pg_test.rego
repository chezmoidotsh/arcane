package main

import rego.v1

# ──────────────────────────────────────────────────────────────────────────────
# Tests for REL003 — CNPG ScheduledBackup must set spec.immediate: true
# ──────────────────────────────────────────────────────────────────────────────

_rel003_sb(spec) := {
    "apiVersion": "postgresql.cnpg.io/v1",
    "kind": "ScheduledBackup",
    "metadata": {"name": "db", "namespace": "databases"},
    "spec": spec,
}

_rel003(doc) := {msg | some msg in deny with input as doc; startswith(msg, "REL003")}

test_rel003_immediate_true_compliant if {
    count(_rel003(_rel003_sb({"schedule": "@weekly", "immediate": true}))) == 0
}

test_rel003_immediate_false_denied if {
    count(_rel003(_rel003_sb({"schedule": "@weekly", "immediate": false}))) == 1
}

test_rel003_immediate_missing_denied if {
    v := _rel003(_rel003_sb({"schedule": "@weekly"}))
    count(v) == 1
    some msg in v
    contains(msg, "\"db\"")
    contains(msg, "\"databases\"")
}

test_rel003_non_scheduled_backup_ignored if {
    doc := {
        "apiVersion": "postgresql.cnpg.io/v1",
        "kind": "Backup",
        "metadata": {"name": "db", "namespace": "databases"},
        "spec": {},
    }
    count(_rel003(doc)) == 0
    other := {
        "apiVersion": "example.com/v1",
        "kind": "ScheduledBackup",
        "metadata": {"name": "db", "namespace": "databases"},
        "spec": {},
    }
    count(_rel003(other)) == 0
}

test_rel003_combine_mode if {
    docs := [
        {"path": "a.yaml", "contents": _rel003_sb({"schedule": "@weekly"})},
        {"path": "b.yaml", "contents": _rel003_sb({"schedule": "@weekly", "immediate": true})},
    ]
    count(_rel003(docs)) == 1
}
