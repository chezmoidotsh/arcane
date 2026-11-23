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

const immichPassword = new random.RandomPassword("password-immich", {
	length: 32,
	special: true,
});
export const immichPasswordSecret = immichPassword.result;

export const immichUser = new truenas.User(
	"user-immich",
	{
		username: "immich",
		fullName: "Compte de service pour Immich",
		password: immichPassword.result,
		uid: 30002,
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
		// without it, this account could own `app.immich` outright and
		// still never be able to reach it.
		groups: [
			builtInUsersGroup.apply((g) => g.id),
			managedApplicationsGroup.id.apply((id) => Number.parseInt(id, 10)),
		],
		home: "/var/empty",
		shell: "/usr/sbin/nologin",
		sudoCommands: [],
	},
	{ parent: immichPassword },
);

// Keeps OpenBao's lungmen.akn/immich/storage/smb secret (read by the
// ExternalSecret backing immich's SMB CSI mount) in sync with this
// account's actual password. Previously nothing in the repo did this --
// Vault's copy was populated by hand once and silently drifted from
// Pulumi's state afterward. See issue 1212.
new vault.kv.SecretV2(
	"smb-secret-immich",
	{
		mount: "lungmen.akn",
		name: "immich/storage/smb",
		dataJson: pulumi.jsonStringify({
			username: "immich",
			password: immichPassword.result,
		}),
		customMetadata: {
			data: {
				description: "Compte SMB d'Immich",
				application: "immich",
				...vaultSecretMetadata(immichPassword),
			},
		},
	},
	{ parent: immichPassword },
);

// This stack can't apply an ACL to `applications/managed/app.immich` itself
// (see ../acls.ts for why) -- `NFSV4_MANAGED_APPLICATION` (owner-only
// read+write) needs to be applied by hand, with this account as the owner,
// via the TrueNAS UI. `toolbox/truenas-docs` turns this assignment into that
// instruction in the generated documentation.

const immichApplicationDataset = zp1hs01.get(
	"applications/managed/app.immich",
).resource;
export const immichAclAssignment: Nfs4AclAssignment = {
	dataset: immichApplicationDataset,
	template: "NFSV4_MANAGED_APPLICATION",
};
