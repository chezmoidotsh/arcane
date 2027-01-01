# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Cursor, Aider, …) working in this repository. This file is the single
source of truth — `CLAUDE.md` and other CLI-specific files defer to it. Every claim below was checked against the actual
tree, git history, or file contents, not assumed — keep it that way when you edit it.

## Repository overview

Arcane is a personal homelab managed as code: two Talos Linux Kubernetes clusters plus a handful of non-Kubernetes
projects, all deployed via GitOps (ArgoCD), with Pulumi for cloud/hypervisor infrastructure, OpenBao for secrets, and
Cilium (CNI + Gateway API) for networking.

The project has been rewritten four times (see `CHANGELOG.md` — it's a narrative, not a real changelog). It is currently
in its **Steel Age (A3)**, which trades universal reproducibility for maintainability:

- **Declarative + versioned** (GitOps rules #1 and #2) — non-negotiable.
- **Selective testing** — only critical infrastructure components are tested.
- **Personal use over reusability** — design choices favor the maintainer, not external users.
- **Pragmatic over perfect** — accept trade-offs that keep the system understandable.

When in doubt, prefer the simple, maintainable option over the clever one. Architecture Decision Records
(`docs/decisions/`) record the reasoning behind the bigger calls — check there before re-litigating something that was
already decided (and check the `status` field: `proposed` and `accepted` aren't always `implemented` yet).

## Project structure

```text
catalog/        Shared, reusable components
├── helm/           Helm chart sources (e.g. mutualized-cnpg-databases)
├── kubernetes/     Shared kustomize bases + reference Helm values for system components on two clusters or more
├── nix/            Nix flake: OCI images (images/), modules (modules/), packages (pkgs/by-name: Omni, …)
├── omni/           Omni cluster-template base, Talos-on-Proxmox machine classes, Talos bootstrap manifests (manifests/)
└── pulumi/         Pulumi components, library and SDKs

fleet/          One directory per deployed element, named <family>.<name> (docs/reference/Nommage-des-Machines-Reference.md)
├── base/           Resources tied to no machine (Cloudflare, Tailscale, B2, global Pocket-Id groups) — Pulumi project `base`
├── clusters/       Talos + ArgoCD clusters: omni/, kubernetes/{src,dist}/{apps,system}/, pulumi/
│   ├── akn.lungmen/    Home applications cluster (active dev, apps added/bumped frequently)
│   └── akn.rhodes/     Core platform — OpenBao, Pocket-Id, the ArgoCD hub (kubernetes/{src,dist}/argocd/) (production)
└── hosts/          Individually configured machines: nix/, pulumi/, fs/, mise/ depending on what they carry
    ├── akn.closure/    Home Assistant (Pulumi only)
    ├── akn.exusiai/    Minecraft (Pelican) host on an OCI Always Free ARM instance — Pulumi + NixOS
    ├── akn.horn/       VPS public-access gateway (Pangolin) — NixOS, deliberately not Kubernetes (ADR-008, ADR-016)
    ├── akn.ptilopsis/  Mac Studio observability appliance — nix-darwin (ADR-022)
    └── core.*/         Proxmox host (pve-01), PBS, NAS and the LXC appliances (omni, oci-registry, talosnet-dns, …)

policies/opa/   OPA/Rego policies for CI-time manifest validation (*.rego, rules/, README.md)

docs/           Documentation, source of the GitHub Wiki: guides/, reference/, procedures/, decisions/ (ADRs),
                migrations/ (plans of one-off migrations in progress), incidents/, experiments/, archives/,
                plan-de-reprise/ (draft, being reworked) (see "Documentation" below)

scripts/        Operational scripts (added to PATH by mise)
.agents/skills/ Reusable skill definitions — one directory per skill, each with its own SKILL.md
.github/        Issue and PR templates, workflows
```

## Technology stack

Grouped by concern rather than alphabetically, since agents usually need "what handles X" more than an inventory.

| Concern               | Current choice                                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kubernetes distro     | Talos Linux, on every cluster                                                                                                                                                                                       |
| Cluster bootstrap     | Sidero Omni (`catalog/omni/` — cluster templates + machine classes) + Talos bootstrap manifests (`catalog/omni/manifests/`)                                                                                         |
| GitOps engine         | ArgoCD — the sole GitOps engine on every Kubernetes cluster (ADR-011)                                                                                                                                               |
| Manifest rendering    | Pre-rendered `dist/` manifests generated from `src/` (ADR-011) — hardens the supply chain and keeps ArgoCD diffs readable. **Never hand-edit `dist/`**; run `dist:render`                                           |
| Cloud/host IaC        | Pulumi (TypeScript), sole tool in use — no Crossplane anywhere in the tree                                                                                                                                          |
| Bare-metal/VPS config | NixOS (`nixos-anywhere` + sops-nix) on the OCI VPSes (`horn.akn`, `exusiai.akn`); the Proxmox host is configured by hand (see `docs/procedures/infrastructure/`)                                                    |
| CNI / NetworkPolicies | Cilium, default-deny by default                                                                                                                                                                                     |
| Ingress / Gateway     | Cilium Gateway API (HTTPRoute, TCPRoute), GatewayClass `cilium` — the only one in use; Envoy Gateway is gone from `fleet/clusters/*/kubernetes/src` (an unused base remains in `catalog/kubernetes/envoy-gateway/`) |
| Internal DNS          | external-dns with the UniFi and BIND/rfc2136 providers (LAN + internal DNS server) — no public DNS record management in this repo                                                                                   |
| TLS                   | cert-manager, DNS-01 validation. Cloudflare's role is limited to the ACME DNS-01 API token (wildcard `chezmoi.sh` certs); it does not manage DNS records or tunnels                                                 |
| Public access         | Pangolin + Gerbil + Traefik on `horn.akn` (a VPS), with Newt tunnel clients in both `lungmen.akn` and `rhodes.akn`                                                                                                  |
| Cluster connectivity  | Tailscale — mandatory for any cluster-to-cluster traffic outside the homelab                                                                                                                                        |
| Block storage         | Proxmox CSI plugin + Proxmox CCM (LVM-thin volumes decoupled from VM lifecycle) — not Longhorn (`docs/experiments/Experimentation-2026-06-17-Proxmox-CSI-et-CCM.md`)                                                |
| Bulk/NAS storage      | SMB CSI driver, mounting NAS shares for Immich, Jellyfin, Paperless-ngx                                                                                                                                             |
| Relational databases  | CloudNative-PG (PostgreSQL) with automated S3 backups. Shared CNPG clusters (`postgres-apps`, `postgres-apps-secured`) exist on `lungmen.akn`; consolidation of the rest is partial (ADR-009)                       |
| Other databases       | None currently deployed                                                                                                                                                                                             |
| Container registry    | Zot (`fleet/hosts/core.oci-registry/`)                                                                                                                                                                              |
| Secrets source        | OpenBao (`https://vault.chezmoi.sh`), synced to Kubernetes `Secret`s via External Secrets Operator; SOPS + age for secrets that must live in Git (ADR-001–004)                                                      |
| Identity / SSO        | Pocket-Id is the **sole** identity provider                                                                                                                                                                         |
| Observability         | VictoriaMetrics + VictoriaLogs + VictoriaTraces + vmalert + Alertmanager on the `ptilopsis.akn` Mac Studio (ADR-022), fed over OTLP/HTTP only (ADR-018) by the `o11y-agent` of each LXC; Grafana on `rhodes.akn`    |
| Policy enforcement    | OPA/Rego, CI-time only via conftest in the compliance workflows (ADR-012) — no in-cluster admission webhook                                                                                                         |
| Network topology      | Dual-NIC Talos VMs + Proxmox SDN zone of type `simple` (`vxlan` deferred, ADR-014, `docs/reference/`)                                                                                                               |
| Linting               | rtunk (trunk-compatible, `.rtunk/rtunk.yaml`) — `mise run lint` / `mise run lint:fix`; CI runs it through the `axnic/rtunk` action                                                                                  |
| Dev environment       | mise (tool versions), Nix flakes (reproducible OCI images), an experimental DevContainer under `docs/experiments/` (not repo-wide)                                                                                  |

## Development environment

All tooling is provisioned through `mise` — never assume system-wide installs.

```sh
mise install        # Install kubectl, helm, argocd, talosctl, openbao, omnictl, cilium-cli, …
mise trust          # Trust .mise.toml (first run only)
```

`mise` sets `KUBECONFIG`, `VAULT_ADDR`, `TALOSCONFIG`, `SOPS_AGE_KEY_FILE`, and adds `scripts/` to PATH.
Element-specific tasks live in `fleet/*/*/.mise.toml` (and `fleet/*/*/pulumi/.mise.toml` for Pulumi).

### Common commands

Operational scripts in `scripts/` (already on PATH after `mise install`):

| Script                                                            | Purpose                                                                                   |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `argocd:app:sync <path>`                                          | Sync an ArgoCD application from its path in the repository                                |
| `app:icon:generator`                                              | Generate app icons from source assets                                                     |
| `bao:kv:copy`                                                     | Copy KV secrets between OpenBao paths/mounts                                              |
| `bao:secret:audit`                                                | OpenBao hygiene audit — naming drift, dangling refs, orphaned secrets (metadata-only)     |
| `bao:smb:drift-check`                                             | Detect drift between Pulumi-managed SMB service-account passwords and OpenBao (hash-only) |
| `cnpg:db:migrate`                                                 | Migrate data between CloudNative-PG clusters                                              |
| `dist:render [--all\|--staged-only\|--changed\|--branch\|<path>]` | Regenerate `dist/` files from `src/` — always use instead of editing dist files manually  |
| `nix:build:image`                                                 | Build a Nix-based OCI image                                                               |
| `nix:build:lxc`                                                   | Build a Nix-based Proxmox LXC image                                                       |
| `nix:hash:update`                                                 | Refresh Nix package hashes                                                                |
| `nonix`                                                           | Run a command outside the Nix sandbox                                                     |
| `omni:template:lint`                                              | Check Omni cluster templates use ADR-014-compliant CIDRs                                  |
| `puuluumi`                                                        | Interactive Pulumi stack picker/wrapper                                                   |
| `talosctl`                                                        | Wrapper around `talosctl` with context management                                         |

Frequently used `mise` tasks:

```sh
mise run bao:login                      # OIDC login to OpenBao (user role)
mise run bao:login:admin                # OIDC login to OpenBao (admin role)
mise run omni:machineclass:list         # List Omni machine classes (catalog/omni/machineclasses/)
mise run omni:machineclass:diff         # Diff local machine-class definitions against Omni
mise run dev:mcp [ro|rw|stop|status]    # Kubernetes + Talos (via Omni) MCP servers in background, read-only by default
```

## GitOps architecture

### ArgoCD (all Kubernetes clusters)

- **App-of-Apps via ApplicationSets**, hosted on `rhodes.akn` (the ArgoCD hub) and bootstrapped by
  `fleet/clusters/akn.rhodes/kubernetes/bootstrap.applications.yaml` (the `argocd` and `seed` Applications). The
  ApplicationSets (`fleet/clusters/akn.rhodes/kubernetes/src/argocd/{seed,shoot}.apps/`) derive the directory of each
  cluster from its Tailscale hostname (`rhodes.akn` → `fleet/clusters/akn.rhodes/`).
- **Apps**: `fleet/clusters/<family>.<name>/kubernetes/src/apps/<app>/` — every directory of `dist/apps/` becomes an
  `Application`, deployed in the namespace of the same name.
- **System components (in-cluster)**: `fleet/clusters/<family>.<name>/kubernetes/src/system/<name>/`. The ArgoCD
  ApplicationSet automatically appends `-system` to the directory name to form the target namespace (e.g.
  `cert-manager/` → namespace `cert-manager-system`). A manifest that sets its own `metadata.namespace` keeps it (the
  Gateways of `cilium/` live in `kube-system`).
- **Cloud/host resources of a cluster**: `fleet/clusters/<family>.<name>/pulumi/` (Pulumi program, `stack/` modules).
- **Omni cluster template**: `fleet/clusters/<family>.<name>/omni/`.
- **Helm overlays**: per-chart `<chart>.helmvalues/` directory (e.g. `cert-manager.helmvalues/`, `openbao.helmvalues/`)
  holding `default.yaml`; cluster-specific overrides live in the same directory (e.g. `override.yaml`) and are wired in
  via the kustomization's `additionalValuesFiles`. Shared catalog defaults instead use
  `catalog/kubernetes/<chart>/helm/default.helmvalues.yaml` / `hardened.helmvalues.yaml`.
- **OIDC** via Pocket-Id (hosted on `rhodes.akn`) for the ArgoCD UI and other admin interfaces. There is no
  gateway-level OIDC filter: each app authenticates its own users (ADR-005, which described Envoy Gateway
  `SecurityPolicy` resources, no longer matches the tree).

`rhodes.akn` is the **core platform cluster** — it hosts the services every other cluster depends on (OpenBao,
Pocket-Id, monitoring collection). Treat it as production: any change there must preserve availability for downstream
clusters.

`lungmen.akn` is the home applications cluster and is under active development — apps are added and bumped frequently.
See `fleet/clusters/akn.lungmen/kubernetes/src/apps/` for the current app inventory; do not enumerate it here.

`horn.akn` (formerly `kazimierz.akn`) is **not** part of the ArgoCD fleet: it is a NixOS VPS (Pangolin stack as
containers) by deliberate choice (ADR-008; its configuration management moved from Ansible to NixOS in ADR-016).

### Rendered manifests pattern (ADR-011)

`dist/` holds fully-rendered Kubernetes manifests generated from `src/` — this is what ArgoCD actually syncs, instead of
letting it fetch Helm charts and evaluate Kustomize at sync time. This exists for supply-chain hardening (no surprise
upstream chart content lands in the cluster unreviewed) and GitOps diffability (a PR diff shows exactly what will change
on the cluster). Always run `dist:render` after touching anything under `src/`; never hand-edit `dist/`.

### Pulumi

- Shared components live in `catalog/pulumi/`.
- One Pulumi project per fleet element, in `fleet/clusters/<family>.<name>/pulumi/`,
  `fleet/hosts/<family>.<name>/pulumi/` and `fleet/base/pulumi/` (project `base`). Projects are named `<name>-<family>`
  (e.g. `rhodes-akn`, `pve-01-core`), stacks `<name>_<family>.live`.
- Secrets are published as Pulumi stack outputs (not pushed to Vault for upstream stacks like LXC).
- The `cluster-vault` component (`catalog/pulumi/components/cluster-vault/`) provisions OpenBao mounts, policies, and
  auth backends per cluster.
- No Crossplane anywhere in the tree — don't resurrect it.

### Secrets

- Source of truth: **OpenBao** at `https://vault.chezmoi.sh`.
- KV mounts follow `<cluster>/` (e.g. `rhodes.akn/`), plus `shared/` and `personal/` (ADR-002/003/004).
- **External Secrets Operator** syncs OpenBao → Kubernetes `Secret` objects.
- **SOPS + age** encrypts secrets that must live in Git; key path is `SOPS_AGE_KEY_FILE`.
- Never commit plaintext secrets. Network policies are mandatory for any app touching secrets.

### Network and security

- **Cilium NetworkPolicies** for microsegmentation — required for every app.
- **Cilium Gateway API** for ingress (HTTPRoute, TCPRoute), all on the `cilium` GatewayClass. Routes are not wrapped in
  an OIDC filter: apps that need authentication handle it themselves (Pocket-Id). The `internal` and `external` Gateways
  live in the `kube-system` namespace (`fleet/clusters/*/kubernetes/src/system/cilium/*.gateway.yaml`).
- **cert-manager** with DNS-01 validation. **external-dns** manages internal-only DNS records via the UniFi and
  BIND/rfc2136 providers — there is no public/Cloudflare-managed DNS zone in this repo.
- **Public access** to home services goes through Pangolin (`horn.akn` VPS) with Newt tunnel clients running in both
  `lungmen.akn` and `rhodes.akn`. Pocket-Id and Grafana on `rhodes.akn` are deliberately exposed this way with
  `sso: false` at the Pangolin layer (each app gates its own login instead of a double auth check) — see the
  Observability section. **Tailscale** is mandatory for cluster-to-cluster connectivity outside the homelab.
- **Network topology**: dual-NIC Talos VMs + a Proxmox SDN zone of type `simple` (`pvenet`, VNet `talosnet`), per
  ADR-014 (`docs/reference/`); the move to a `vxlan` zone waits for a second Proxmox node.

### Storage and databases

- **Proxmox CSI plugin + Proxmox CCM** provision block storage as LVM-thin volumes on the Proxmox hypervisor, decoupled
  from VM lifecycle — not Longhorn (see `docs/experiments/Experimentation-2026-06-17-Proxmox-CSI-et-CCM.md`).
- **SMB CSI driver** mounts NAS shares for bulk media (Immich, Jellyfin, Paperless-ngx).
- **CloudNative-PG** for PostgreSQL clusters with automated S3 backups (backup resources live next to each cluster
  definition under `fleet/clusters/*/kubernetes/src/`). Consolidating into fewer shared clusters is partly done on
  `lungmen.akn` (ADR-009).
- No MongoDB/Percona workloads currently exist in the tree — don't assume that stack is available.
- Database migrations between CNPG clusters use `scripts/cnpg:db:migrate` (see `.agents/skills/cnpg-backup/SKILL.md` for
  the backup procedure, `.agents/skills/cnpg-troubleshoot/SKILL.md` for troubleshooting).

### Observability

- **VictoriaMetrics + VictoriaLogs + VictoriaTraces + vmalert + Alertmanager** run centrally on a dedicated Mac Studio,
  `ptilopsis.akn` (nix-darwin, ADR-022, `fleet/hosts/akn.ptilopsis/`), fronted by Caddy. The only write path is
  OTLP/HTTP on `:4318` (ADR-018), through an OTLP gateway (an OpenTelemetry Collector that turns OTLP/JSON into
  protobuf); `:443` is read-only. It is fed by the shared `catalog/nix/modules/o11y-agent/` (`catalog.o11yAgent`) of
  each LXC, by the Proxmox VE metric server, and on `lungmen.akn` and `rhodes.akn` by the OpenTelemetry Collectors of
  `catalog/kubernetes/o11y-agent/` (namespace `o11y-agent-system`, OpenTelemetry Operator): a hostNetwork node agent
  (node metrics, kubelet stats, pod and Talos logs, ServiceMonitor/PodMonitor and `prometheus.io/*` scrapes through the
  Target Allocator) and a cluster agent (cluster state, events, CRD snapshots). No `VMAgent`: OTLP only. Per-flow Hubble
  export is not done yet (#1516).
- `rhodes.akn` is the exception: **Grafana** runs in-cluster there as a full Grafana Operator instance with its own CNPG
  database (`fleet/clusters/akn.rhodes/kubernetes/src/apps/o11y/`). It reads the Mac's Victoria stack as datasources and
  authenticates via Pocket-Id OIDC. The Grafana Operator itself runs in `o11y-agent-system` on every cluster: on
  `rhodes.akn` it manages that instance, elsewhere it points at it in external mode to import the cluster's dashboards.
  Don't assume Grafana is just a dashboard the appliance serves — check the actual cluster before changing anything
  observability-related.
- Both Pocket-Id (`auth.chezmoi.sh`) and this Grafana (`o11y.chezmoi.sh`) are publicly exposed through Pangolin
  (`fleet/clusters/akn.rhodes/pulumi/stack/apps/*/pangolin.ts`, `sso: false` at the Pangolin layer — by design, each app
  authenticates its own users, so this isn't "no auth", just no double gate). OpenBao (`vault.chezmoi.sh`) is not
  exposed this way and stays LAN/Tailscale-only.

### Important paths

- Documentation: `docs/` — see "Documentation" below
- Bootstrap guides: `docs/guides/Initialiser-*.md` (`lungmen.akn`, `horn.akn` — formerly `kazimierz.akn`, `exusiai.akn`
  — formerly `rimbilliton.akn`); disaster recovery: `docs/plan-de-reprise/brouillon/Plan-de-Reprise-apres-Sinistre.md`,
  and for `rhodes.akn` `docs/plan-de-reprise/brouillon/Restaurer-Rhodes.md`
- Architecture diagrams: `fleet/*/*/architecture.d2` → `fleet/*/*/assets/architecture*.svg` (`mise run` task of each
  element)
- Shared D2 styles: `docs/assets/d2/styles.architecture.d2`
- ADRs: `docs/decisions/` — check `status` (proposed/accepted/implemented) before treating one as current behavior
- Experiments: `docs/experiments/Experimentation-*.md` (write-ups); the code sits in the sub-directories next to them
- Incidents: `docs/incidents/` — postmortems for production issues
- Archives: `docs/archives/` — records of finished migrations and past audits (e.g. the documentation audit of #1257)
- Network reference: `docs/reference/Reseau-Reference.md` (topology), `docs/reference/IPAM-Reference.md` (IPAM)

## Documentation

`docs/` is the documentation of the repository and the source of the GitHub Wiki. It is organised in directories by page
type and its pages link to each other with relative `.md` links, so it reads well when browsing the repository. The
`wiki` workflow publishes it to the GitHub Wiki on every push to `main` (`scripts/wiki:publish` rewrites the links).

It follows a common standard (issue #1257, migration finished on 2026-10-11).
`docs/archives/AUDIT-20261011-00-Audit-de-la-Documentation.md` records the audit it was based on. `docs/.wiki-legacy`
lists the paths that are neither linted nor published: the README of the experiment code directories
(`experiments/*/*`). Any `README.md` is also skipped by name: it describes its directory (see
`docs/incidents/README.md`).

- Write and edit pages with the `documentation-writer` skill (style guide, page templates). `scripts/wiki:lint` enforces
  the mechanical rules; it runs as the `wiki-lint` linter of rtunk (`.rtunk/local-plugin/`), so `mise run lint` and the
  CI both run it.
- Pages are written in **French** (the repository's code, commits, issues and agent files stay in English). Records
  (ADRs, post-mortems, archives) keep the facts of their time; the last section of a page is `## Pour aller plus loin`.
- Page names are unique across `docs/`, directories are lower-case, file names are `Title-Case-With-Hyphens.md` (ASCII,
  no accents).
- READMEs that describe a directory stay next to the code. OPA policy documentation (`policies/opa/`) never goes in
  `docs/`.

## Commits and pull requests

This repository uses a **symbol-based commit type convention** with mandatory square-bracket scopes, validated by
`commitlint` (`.commitlintrc.js` is the authoritative source for allowed types and scopes).

Format: `type[scope]: Subject` — e.g. `+[fleet:lungmen.akn]: Add Forgejo`, `^[deps]: cert-manager to v1.16.0`,
`![fleet:rhodes.akn]: Fix OIDC redirect loop`. Breaking changes use `+!`, `~!`, or `-!` as the type.

Detailed conventions, formats, and validation tooling live in skill definitions — read the relevant one **before**
running `git commit` or opening a PR, they enforce project conventions and surface required pre-flight checks
(signature, validator, etc.):

- `.agents/skills/git-commit/SKILL.md` — commit format, scopes, body rules, validation
- `.agents/skills/create-pr/SKILL.md` — branch naming, PR templates, pre-flight checks, post-creation monitoring
- `.agents/skills/documentation-writer/SKILL.md` — every document: wiki pages, procedures (SOP), ADRs, post-mortems;
  routes to the right template and holds the style guide
- `.agents/skills/create-issue/SKILL.md` — issue drafting conventions
- `.github/PULL_REQUEST_TEMPLATE/` — feature / bugfix / refactoring templates

`.agents/skills/` holds 16 skills in total (operational runbooks like `cnpg-troubleshoot`, `omni-talos-troubleshoot`,
`lxc-maintenance`, `provider-upgrade`; process skills like `documentation-writer`, `triage-issues`, `auto-file-bug`;
Pulumi-specific ones like `pulumi-overview`, `pulumi-best-practices`, `pulumi-component`,
`pulumi-debug-failed-operation`) — check that directory for something matching your task before improvising a procedure
from scratch.

In short:

- One logical change per commit; multiple scopes allowed when atomic (`scope1,scope2`).
- Commit subject starts with an uppercase letter after the scope.
- Body explains **why**, not **what**, wrapped at 80 chars.
- Commits must be GPG-signed (`-S`); `Signed-off-by` (`-s`) is the human committer's responsibility — agents must not
  add it on the user's behalf.
- Use `Assisted-by: <provider>:<model>` to attribute AI involvement.

## CI and linting

Workflows live in `.github/workflows/`, named `<sorted triggers>.<action>.yaml`. House style: a banner (purpose, events,
permissions), SHA-pinned actions, `permissions: {}` at the top with each job declaring what it needs, and a
`concurrency` group.

- **Linting** is rtunk (`.rtunk/rtunk.yaml`, trunk-compatible): `mise run lint`, `mise run lint:fix` (the repo-local
  linters `wiki-lint` and `fleet-structure` live in `.rtunk/local-plugin/linters/`). CI runs it through the
  `axnic/rtunk` action (`merge_group,pull_request.all.lint.yaml`). OPA policies are _not_ part of it: the compliance
  workflows run conftest on the rendered `dist/` directories.
- **PR Agent** (`issue_comment,pull_request.pr-agent.yaml`) answers `/describe`, `/review`, `/improve`, `/ask` and
  `/help` in pull request comments — nothing runs automatically, and its answers are advisory. It needs the repository
  secret `OPENROUTER_API_KEY` (created by hand) and the repository variable `PR_AGENT_ALLOWED_USERS` (JSON list of
  GitHub logins, e.g. `["xunleii"]`); without them it does nothing.
- **Wiki** (`push,workflow_dispatch.wiki.yaml`) publishes the migrated pages of `docs/` to the GitHub wiki on every push
  to `main` that touches it. The wiki must be enabled and initialised once by hand (create one page in the UI).

## Operating constraints for AI agents

### Never dump the full environment

A pre-tool hook (`.agents/hooks/`) denies any Bash command that dumps the
whole environment — `env`, `mise env`, `printenv`, `set`, `export`, `declare -x` — even mid-chain (`build && env`). All
other Bash output is piped through a gitleaks-based filter that replaces detected secrets with `[REDACTED:<rule>]`
before it reaches the model. Don't try to work around either mechanism (e.g. by reading `/proc/self/environ`); read a
single named variable instead, or use `mise exec -- <cmd>` / `mise run <task>`. Claude Code and Mistral Vibe run these
hooks — check for equivalent guardrails if you're a different agent.

The guardrails have one source, `.agents/hooks/`. `.claude/settings.json` and `.vibe/hooks.toml` only wire it: add a
guard to both, then run `sh .agents/hooks/test.sh`. Mistral Vibe runs project hooks only in a trusted folder.

### Asking questions — always use the interactive tool

When you need input from the user, use the platform's interactive question tool rather than embedding the question in
plain text output:

- **OpenCode** → `question` tool
- **Claude Code / other agents** → equivalent ask/prompt tool if available; fall back to plain text only when no
  interactive tool exists in the current runtime

Using the interactive tool lets the user answer without consuming a full premium response turn. Plain-text questions
buried in a response are easy to miss and expensive to answer. This applies everywhere: missing context, ambiguous
decisions, confirmation before destructive actions, clarification on scope.

### CLI: no interactive commands, no pagers

Agents cannot drive interactive tools or scroll through pagers. Always:

- Append `| cat` or use `--no-pager` for git: `git --no-pager log`, `git --no-pager diff`.
- Avoid `less`, `more`, `man`, `git rebase -i`, `git add -p`, `git add -i`.
- Prefer batch operations and explicit file arguments over interactive selection.

If the user requests an interactive flow, explain the limitation and propose the non-interactive equivalent
(`git rebase --continue`, `git add file1 file2`, `cat file`, …).

### kubectl apply: always use --server-side

Client-side `kubectl apply` writes the full manifest into the `kubectl.kubernetes.io/last-applied-configuration`
annotation. Kubernetes caps total `metadata.annotations` size at 262144 bytes per object; large CRDs (CloudNativePG's
`Cluster`/`Pooler` schemas, for example) can exceed that on their own, and once the annotation is oversized any further
write to the object — server-side apply included — is rejected until the annotation is removed. Always pass
`--server-side` for manual `kubectl apply` against this repo's clusters; it never writes that annotation.

### Destructive and shared-state operations

- Never force-push, `git reset --hard`, drop branches, or rewrite published history without explicit user confirmation
  in this turn.
- Never push to `main`: changes reach it through a pull request only. A pre-tool hook
  (`.agents/hooks/deny-main-push`) denies any `git push` that targets main/master or lacks an explicit remote and
  target; push with `git push origin HEAD:refs/heads/<branch>` (this repo has `push.default=upstream`, so an implicit
  target can resolve to `main` for a branch created from `origin/main`).
- Never auto-update or close GitHub issues; propose the action and wait.
- For anything that affects shared state (pushes, PR creation/comments, deployments), confirm before acting — even if a
  similar action was authorized earlier in the session.

### Session documentation (for multi-step work)

When a task spans 3+ steps, involves architecture decisions, or requires context across multiple exchanges, maintain a
session document in `.agents/sessions/` named `YYYYMMDD-description.md`. Ask the user before creating one.

Minimum template:

```markdown
# <title>

## Objective

<what we're trying to achieve>

## Context & reflections

<decisions, alternatives considered, open questions>

## Change history

- <chronological log of significant actions>

## Attention points

<risks, blockers, pending user decisions>

## Next steps

- [ ] <prioritized actions>
```

Update the document when context shifts significantly, re-read it every ~15 exchanges, and ask the user before deleting
it once the work is merged.

Skip session docs for one-off questions, single-file edits, or trivial changes.

### Scope management

- Surface deviations from the stated objective explicitly.
- For unrelated bugs or improvements discovered along the way, propose a separate GitHub issue rather than expanding the
  current change.
- **Exception — serious bugs, filed automatically:** when what you found is evidenced (not a hunch), would cause real
  harm if it recurred (outage, data loss, security exposure, silent corruption), and doesn't require expanding the
  current task to fix, don't just propose it — file the issue yourself, without waiting for a go-ahead. Do this via a
  fresh subagent (not a context-inheriting fork) carrying a self-contained brief, so drafting the issue doesn't cost the
  current conversation's context. See `.agents/skills/auto-file-bug/SKILL.md` for the exact severity bar and workflow.
- Ask permission before spending time on investigations that aren't strictly required to complete the user's request.

## Operational quick reference

### ArgoCD sync issues

```sh
argocd app get <namespace>/<name>
./scripts/argocd:app:sync fleet/clusters/<family>.<name>/kubernetes/src/apps/<app>
kubectl get externalsecrets -n <namespace>
```

### Pulumi / Infrastructure

```sh
pulumi stack                    # show current stack
pulumi preview                  # diff pending changes (mise run pulumi:diff)
pulumi up                       # apply changes (mise run pulumi:apply)
vault auth -method=oidc        # via mise run bao:login
```

### Network

```sh
cilium status
kubectl get netpol -A
kubectl get httproute,gateway -A
```

### Storage

```sh
kubectl get storageclass                       # expect proxmox-lvmthin-* as default, not longhorn
kubectl get pvc -A -o wide
```

### Observability checks

```sh
# Metrics/logs live on the central appliance (ptilopsis.akn), fed by the in-cluster OTel agents. The o11y namespace holds Grafana (rhodes.akn)
kubectl get pods -n o11y-agent-system
kubectl get pods -n o11y
```
