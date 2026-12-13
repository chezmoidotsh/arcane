# REL003 — CNPG ScheduledBackup must set `spec.immediate: true`

| Field       | Value                                              |
| ----------- | -------------------------------------------------- |
| ID          | REL003                                             |
| Severity    | Medium                                             |
| Category    | Reliability / Backup                               |
| Scope       | All namespaces (CloudNative-PG `ScheduledBackup`)  |
| Enforcement | CI-time (conftest)                                 |

## Rationale

A CloudNative-PG `ScheduledBackup` only takes its first backup at the first tick of its schedule. With `@weekly`, a
brand-new database stays without any base backup for up to a week. `spec.immediate: true` triggers a backup as soon as
the `ScheduledBackup` is created.

Note that `immediate` only fires on object creation: adding it to an existing `ScheduledBackup` does not trigger a
backup.

## Background

Introduced after the incident of 2026-11-12 (`grafana-database` recreated with WAL archiving broken and no backup, see
`docs/incidents/Incident-2026-11-12-WAL-Plein-CNPG-Grafana-Secret-Manquant.md`, issue #1650).

## Policy files

| File                                  | Scope                                                         |
| ------------------------------------- | ------------------------------------------------------------- |
| `policies/REL003:cloudnative-pg.rego` | CloudNative-PG `ScheduledBackup` (`postgresql.cnpg.io/v1`)    |

## What is checked

A `postgresql.cnpg.io/v1` `ScheduledBackup` is denied unless `spec.immediate` is explicitly `true` (missing or `false`
are both denied). The message names the `ScheduledBackup` and its namespace.

## Enforcement

```sh
# CI (GitHub Actions)
conftest test fleet/clusters/*/kubernetes/dist --policy policies/opa/ --combine

# Local
mise exec conftest -- conftest test <manifest.yaml> -p policies/opa/

# OPA unit tests
mise exec opa -- opa test policies/opa/ -v
```

CI enforcement is **blocking**. All manifests in `fleet/clusters/*/kubernetes/dist/` must be compliant before merging.
