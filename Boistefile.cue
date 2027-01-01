// Arcane: Claude Code in a sandbox with read-write access to the clusters, OpenBao, the
// clouds of the repo and SOPS. PRs and commits go through the owner's Copilot GitHub account
// (anicolaie-copilot). No secret value is in this file: each credential is a reference to a
// file or to a command that runs on the Host (fnox, gh).

package lb

import (
	"la-boiste.dev/boiste/mise"
	"la-boiste.dev/boiste/mise/agentic"
	"la-boiste.dev/boiste/mise/lang"
	"la-boiste.dev/boiste/mise/preset"
	"la-boiste.dev/boiste/mise/scm"
)

name: "arcane"

// No credential file of the Host is mounted: kubeconfig and talosconfig are generated in the
// sandbox (see the reminders).

volumes: {
	work: {kind: "disk", size: "30G"}   // the clone of arcane
	claude: {kind: "disk", size: "5G"} // sign-in and history of Claude Code
	tailscale: {kind: "disk", size: "1G"} // node key of the sandbox on the tailnet (survives rebuilds)
}

sandbox: mise.#Sandbox &

	(agentic.claude & {#state: volumes.claude}).#use &

	// Clone and push over HTTPS only.
	scm.github.#use &

	lang.node.pnpm.#use &

	// python + uv: the repo's mise creates its venv with them (.mise/python). go and rust:
	// the repo's mise installs go: and cargo: tools (kubectl-cnpg, ulid-cli).
	lang.python.uv.#use &
	lang.go.#use &
	preset.dev."rust-native".#use & // rust + C toolchain (cc): cargo:ulid-cli needs a linker

	// kubectl, kustomize, helm, k9s and argocd.
	preset.devops.argocd.#use &
	preset.devops.pulumi.#use &

	// OpenBao CLI (`#free`: openbao, not vault).
	(preset.devops.vault & {#free: true}).#use &
{
	#mise: {
		shell: "zsh"
		packages: {jq: true, ripgrep: true, "openssh-keygen": true, tailscale: true, "eudev-libs": true, coreutils: true, "python-3.13": true} // openssh-keygen signs commits; coreutils: GNU mktemp, python-3.13: system python3 (the oci-cli installer runs outside the mise env and needs both)
		// Every version is pinned. Source: the repo .mise.toml when it pins one (omnictl), else the
		// version that installed in the sandbox image on 2026-12-29 (the repo says "latest").
		tools: {
			"bitwarden-secrets-manager": "2.1.0" // bws: Bitwarden Secrets Manager CLI, the backend of fnox (BWS token, age key, provider tokens)
			"cilium-cli":                "0.20.3" // cilium status/connectivity checks on the clusters (CNI + Gateway API)
			conftest:                    "0.71.1" // runs the OPA policies of policies/opa on the rendered dist/ manifests (CI compliance)
			fnox:                        "1.57.0" // resolves secrets on demand (`fnox exec -- <cmd>`); "latest" is hidden by the 24h minimum_release_age and older releases need libudev
			gh:                          "2.108.0" // PRs and issues with the Copilot account (GH_TOKEN)
			gitleaks:                    "8.30.1" // secret scan; the repo hook .claude/hooks/redact-secrets redacts Bash output with it
			kubelogin:                   "1.36.5" // kubectl oidc-login, used by the exec auth of the cluster kubeconfig
			omnictl:                     "1.12.2" // Sidero Omni CLI: cluster templates and machine classes (pinned by the repo .mise.toml)
			opa:                         "1.23.3" // evaluates the Rego policies of policies/opa
			sops:                        "3.13.3" // encrypts/decrypts the secrets kept in Git (age key from fnox)
			talosctl:                    "1.15.0" // Talos node and cluster management (scripts/talosctl)
			yq:                          "4.55.1" // YAML/JSON editing in scripts and manifests
		}

		// Commits are authored by the Copilot account.
		git: {
			name:  "Alexandre NICOLAIE - Copilot Account"
			email: "271942102+anicolaie-copilot@users.noreply.github.com"
			// Public key "boiste-daily" (private half stays in the agent behind ~/.ssh/lb_agent.sock).
			// The owner must register it as a signing key on the anicolaie-copilot GitHub account.
			sign: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAII24ExjuhkwRQ6iLlRUImf4T9kuji2KXvDxUeW/9SKm5 boiste-daily"
		}
	}

	// mise fetches the "skill" of fnox from its source repository at install time.
	// The shared builder cache (32G) filled up: a larger value recreates it (cache only).
	image: build: resources: disk: "64G"
	image: build: allowOutbound: {
		"api.github.com:443":            true
		"codeload.github.com:443":       true
		"raw.githubusercontent.com:443": true
	}

	resources: {cpus: 4, memory: "8G", disk: "30G"}

	// --- Data volumes ---------------------------------------------------------------------------
	mounts: {
		"/home/agent/work": volumes.work
		"/var/lib/tailscale": volumes.tailscale
	}

	env: {
		FNOX_PROFILE: "sandbox" // BWS token/project come from the env, not the Keychain (.fnox.toml)

		// Bitwarden Secrets Manager. The repo's fnox (.fnox.toml) resolves every other credential
		// (Pulumi state/S3, Cloudflare, Pocket-Id, Pangolin, Garage, Tailscale, B2, Proxmox, PBS,
		// TrueNAS, the age key) inside the sandbox: `fnox exec -- <cmd>`.
		// REAL values enter the MicroVM, readable by the agent: a placeholder cannot work, because
		// bws derives its decryption key from the token on the client. It is therefore the token of a
		// sandbox-only machine account, which reads just the secrets the repo needs: the Host reads it
		// from the secret "[sbx] Bitwarden token" with its own token (SBX_BWS_ACCESS_TOKEN in .fnox.toml).
		// The project is the same. Start the sandbox from the repo, so that fnox finds that file.
		BWS_ACCESS_TOKEN: from: command: "BWS_SERVER_URL=https://vault.bitwarden.eu fnox get SBX_BWS_ACCESS_TOKEN"
		BWS_PROJECT_ID:   from: command: "fnox get BWS_PROJECT_ID"
		BWS_SERVER_URL:   "https://vault.bitwarden.eu" // EU region, as in .fnox.toml
	}

	// --- Token sent in HTTP headers: the MicroVM holds a placeholder only (fnox has no GitHub entry) ----------------------
	secrets: {
		GH_TOKEN: { // anicolaie-copilot, not xunleii
			from: command: "gh auth token --user anicolaie-copilot"
			sendTo: {"api.github.com": true, "github.com": true}
		}
	}

	// --- Tailscale (userspace networking, no TUN) -----------------------------------------------
	// tailscaled runs as a SOCKS5/HTTP proxy on 127.0.0.1:1055. First login is interactive:
	//   la-boiste ssh -- tailscale up --operator=agent --hostname=arcane-sandbox --accept-dns=false
	// tailscaled runs as root; the step below sets the operator to "agent" so no sudo is needed.
	// `tailscale up` is declarative and RESETS the operator unless --operator=agent is repeated:
	// without it the next tailscale command of agent is denied until the sandbox restarts.
	// (open the printed URL on the Host; the key is then kept in the "tailscale" volume.)
	// Use it per command: ALL_PROXY=socks5h://127.0.0.1:1055 kubectl ... ; ssh uses `tailscale nc`.
	// The proxy is not set globally on purpose: a dead tailscaled must not break Claude Code.
	// Alternative without a browser: an auth key (tag-scoped, reusable=false) passed by the owner.
	provision: "30-tailscaled": {
		run: "mkdir -p /var/run/tailscale && (nohup tailscaled --tun=userspace-networking --socks5-server=127.0.0.1:1055 --outbound-http-proxy-listen=127.0.0.1:1055 --state=/var/lib/tailscale/tailscaled.state >/var/log/tailscaled.log 2>&1 &) ; for i in 1 2 3 4 5 6 7 8 9 10; do tailscale status >/dev/null 2>&1 && break; [ $i = 10 ] || sleep 1; done; tailscale set --operator=agent >/dev/null 2>&1 || true"
		optional: true
	}
	env: TS_NO_LOGS_NO_SUPPORT: "true"
	files: "/etc/ssh/ssh_config.d/60-tailscale.conf": content: "Host *.ts.net\n    ProxyCommand tailscale nc %h %p\n"

	// --- What is left to do by hand (la boiste runs none of it) -------------------------------
	reminders: {
		tailscale: {
			title: "Sign in to Tailscale"
			on: check: "tailscale status"
			message: "la-boiste ssh -- tailscale up --operator=agent --hostname=arcane-sandbox --accept-dns=false"
		}
		o11y: {
			title: "Add the o11y MCP"
			on: check: "claude mcp get o11y"
			message: "la-boiste ssh -- claude mcp add --scope user --transport http o11y https://o11y.mcp.chezmoi.sh/mcp (then /mcp in Claude to sign in)"
		}
		kubeconfig: {
			title: "Generate the cluster kubeconfig"
			on: firstStart: true
			message: "In the clone of arcane: omnictl kubeconfig -c <cluster> --service-account --user admin -f \"${KUBECONFIG}\""
		}
	}

	// --- Network ------------------------------------------------------------------------------
	// Needed for names that resolve to private/Tailscale addresses (horn-akn.*.ts.net, LAN hosts).
	// FLAG: this lets the sandbox reach the local network names listed below.
	allowPrivateDomains: true
	allowOutbound: {
		// Helm chart repositories and OCI registries referenced by the repo (dist:render), plus
		// the hosts that GitHub and ghcr.io redirect downloads to.
		"charts.jetstack.io:443":                true
		"charts.external-secrets.io:443":        true
		"charts.fossorial.io:443":               true
		"helm.cilium.io:443":                    true
		"pkgs.tailscale.com:443":                true
		"argoproj.github.io:443":                true
		"cloudnative-pg.github.io:443":          true
		"grafana.github.io:443":                 true
		"kubernetes-sigs.github.io:443":         true
		"open-telemetry.github.io:443":          true
		"openbao.github.io:443":                 true
		"prometheus-community.github.io:443":    true
		"vmware-tanzu.github.io:443":            true
		"raw.githubusercontent.com:443":         true
		"ghcr.io:443":                           true
		"pkg-containers.githubusercontent.com:443": true
		"objects.githubusercontent.com:443":     true
		"release-assets.githubusercontent.com:443": true

		// Tailscale: control plane, login, DERP relays. A wildcard is used (its matching is not known);
		// direct UDP to peers is not allowed, so traffic goes through DERP.
		"*.tailscale.com:443": true

		// Hosts of `mise install` in the repo (toolchains, version lists, sigstore verification).
		"nodejs.org:443":                true
		"get.helm.sh:443":               true
		"dl.k8s.io:443":                 true
		"mise-versions.jdx.dev:443":     true
		"tuf-repo-cdn.sigstore.dev:443": true
		"storage.googleapis.com:443":    true // go proxy redirects here

		// Bitwarden Secrets Manager (EU), used by fnox.
		"vault.bitwarden.eu:443":    true
		"api.bitwarden.eu:443":      true
		"identity.bitwarden.eu:443": true

		// Clouds and SaaS used by the Pulumi programs.
		"api.cloudflare.com:443":  true
		"api.tailscale.com:443":   true
		"api.backblazeb2.com:443": true
		"*.eu-paris-1.oraclecloud.com:443": true // OCI, whole region (wildcard matching not verified)

		// Self-hosted services, LAN or Tailscale (see the notes below).
		"vault.chezmoi.sh:443":                 true // OpenBao
		"auth.chezmoi.sh:443":                  true // Pocket-Id
		"omni.chezmoi.sh:443":                  true
		"o11y.mcp.chezmoi.sh:443":              true // Grafana MCP (read metrics and logs without kubectl)
		"kube.omni.chezmoi.sh:443":             true // kubeconfig of the Omni proxy
		"kubernetes.lungmen.akn.chezmoi.sh:6443": true
		"s3.chezmoi.sh:443":                    true // Pulumi state backend
		"pulumi-states.s3.chezmoi.sh:443":      true // same, bucket-style host used by the S3 client
		"admin.s3.chezmoi.sh:443":              true // Garage admin
		"nas.chezmoi.sh:443":                   true
		"pbs.pve.chezmoi.sh:8007":              true
		"pve-01.pve.chezmoi.sh:8006":           true
		"horn-akn.tail831c5d.ts.net:443":       true // Pangolin API (Tailscale)
	}
}
