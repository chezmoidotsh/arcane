import * as pulumi from "@pulumi/pulumi";

// Every input of the program is read here, once. The other modules import what they need.
const config = new pulumi.Config();

export const kubernetesContext = new pulumi.Config("kubernetes").require("context");

// The Vault resources (system/vault.ts) talk to the OpenBao that runs on this very cluster: on a first install or a
// recovery there is nothing to talk to yet. Run `pulumi config set isOpenbaoReady false` until OpenBao is up and unsealed, then
// `pulumi config rm isOpenbaoReady` and apply again. On by default, because turning it off on a stack that already holds these
// resources DELETES them from Vault.
export const isOpenbaoReady = config.getBoolean("isOpenbaoReady") ?? true;

export const cloudflare = {
	accountId: config.requireSecret("cloudflare_account_id"),
	zoneId: config.requireSecret("cloudflare_zone_id"),
};

// Group membership (admin/maison/famille) is managed in chezmoi.sh, not here: read across through a StackReference
// rather than duplicated. Used by the Pocket-Id clients.
const chezmoiSh = new pulumi.StackReference("chezmoi.sh", {
	name: "organization/base/base.live",
});

export const adminGroupId = chezmoiSh.getOutput("adminGroupId") as pulumi.Output<string>;
