import { vaultSecretMetadata } from "@chezmoi.sh/pulumi-lib";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";
import * as truenas from "@pulumi/truenas";
import * as vault from "@pulumi/vault";

import { zp1hs01 } from "../../storage/zpools/zp1hs01";
import { managedApplicationsGroup, type Nfs4AclAssignment } from "../acls";
import { builtInUsersGroup } from "../identities";

// See ./README.md for the shared conventions (UID range, field choices,
// password/parent handling) every account in this directory follows.
//
// Username is `paperless`, not `paperless-ngx` -- this file is named after
// the app (matching the `applications/managed/com.paperless-ngx` dataset
// and every other reference to this app elsewhere in the repo), but the
// account itself is just called `paperless`.

const paperlessPassword = new random.RandomPassword("password-paperless", {
	length: 32,
	special: true,
});
export const paperlessPasswordSecret = paperlessPassword.result;

export const paperlessUser = new truenas.User(
	"user-paperless",
	{
		username: "paperless",
		fullName: "Compte de service pour Paperless-ngx",
		password: paperlessPassword.result,
		uid: 30003,
		smb: true,
		groupCreate: true,
		// TrueNAS automatically adds every `smb: true` account to its
		// built-in `builtin_users` group on creation -- not something this
		// stack asked for, but not undesirable either (see ../acls.ts:
		// that's the exact group NFSV4_SMB_ALL/NFSV4_SMB_VIEWER grant
		// access to). Declaring it explicitly here, instead of `[]`, stops
		// `pulumi preview` from perpetually trying to revert it: `[]` was
		// never a state TrueNAS would actually hold.
		//
		// `managed_applications` (see ../acls.ts) is what's meant to carry
		// execute/traverse on the `applications/managed` parent directory --
		// without it, this account could own `com.paperless-ngx` outright
		// and still never be able to reach it.
		groups: [
			builtInUsersGroup.apply((g) => g.id),
			managedApplicationsGroup.id.apply((id) => Number.parseInt(id, 10)),
		],
		home: "/var/empty",
		shell: "/usr/sbin/nologin",
		sudoCommands: [],
	},
	{ parent: paperlessPassword },
);

// Keeps OpenBao's lungmen.akn/paperless-ngx/storage/smb secret (read by
// the ExternalSecret backing paperless-ngx's SMB CSI mount) in sync with
// this account's actual password. Previously nothing in the repo did
// this -- Vault's copy was populated by hand once and silently drifted
// from Pulumi's state afterward. See issue 1212. The Vault path key is
// `paperless-ngx` (the app), the `username` field inside is `paperless`
// (the actual TrueNAS account, see the note above).
new vault.kv.SecretV2(
	"smb-secret-paperless",
	{
		mount: "lungmen.akn",
		name: "paperless-ngx/storage/smb",
		dataJson: pulumi.jsonStringify({
			username: "paperless",
			password: paperlessPassword.result,
		}),
		customMetadata: {
			data: {
				description: "Compte SMB de Paperless-ngx",
				application: "paperless-ngx",
				...vaultSecretMetadata(paperlessPassword),
			},
		},
	},
	{ parent: paperlessPassword },
);

// This stack can't apply an ACL to `applications/managed/com.paperless-ngx`
// itself (see ../acls.ts for why) -- `NFSV4_MANAGED_APPLICATION`
// (owner-only read+write) needs to be applied by hand, with this account
// as the owner, via the TrueNAS UI. `toolbox/truenas-docs` turns this
// assignment into that instruction in the generated documentation.

const paperlessApplicationDataset = zp1hs01.get(
	"applications/managed/com.paperless-ngx",
).resource;
export const paperlessAclAssignment: Nfs4AclAssignment = {
	dataset: paperlessApplicationDataset,
	template: "NFSV4_MANAGED_APPLICATION",
};
