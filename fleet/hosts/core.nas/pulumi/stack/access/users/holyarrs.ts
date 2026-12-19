import { vaultSecretMetadata } from "@chezmoi.sh/pulumi-lib";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";
import * as truenas from "@pulumi/truenas";
import * as vault from "@pulumi/vault";

import { builtInUsersGroup } from "../identities";

// See ./README.md for the shared conventions. Owns no dataset: it writes to the
// media shares through the `builtin_users` MODIFY entry of `NFSV4_SMB_MEDIA`
// (../acls.ts), which only pins Jellyfin and FireStickTV to read-only.

const holyarrsPassword = new random.RandomPassword("password-holyarrs", {
	length: 32,
	special: true,
});
export const holyarrsPasswordSecret = holyarrsPassword.result;

export const holyarrsUser = new truenas.User(
	"user-holyarrs",
	{
		username: "holyarrs",
		fullName: "Compte de service pour HolyArrs",
		password: holyarrsPassword.result,
		uid: 30005,
		smb: true,
		groupCreate: true,
		// TrueNAS automatically adds every `smb: true` account to its
		// built-in `builtin_users` group on creation -- not something this
		// stack asked for, but not undesirable either (see ../acls.ts:
		// that's the exact group NFSV4_SMB_ALL/NFSV4_SMB_VIEWER grant
		// access to). Declaring it explicitly here, instead of `[]`, stops
		// `pulumi preview` from perpetually trying to revert it: `[]` was
		// never a state TrueNAS would actually hold.
		groups: [builtInUsersGroup.apply((g) => g.id)],
		home: "/var/empty",
		shell: "/usr/sbin/nologin",
		sudoCommands: [],
	},
	{ parent: holyarrsPassword },
);

// OpenBao copy read by the ExternalSecret behind the SMB CSI mounts.
new vault.kv.SecretV2(
	"smb-secret-holyarrs",
	{
		mount: "lungmen.akn",
		name: "holyarrs/storage/smb",
		dataJson: pulumi.jsonStringify({
			username: "holyarrs",
			password: holyarrsPassword.result,
		}),
		customMetadata: {
			data: {
				description: "Compte SMB de HolyArrs",
				application: "holyarrs",
				...vaultSecretMetadata(holyarrsPassword),
			},
		},
	},
	{ parent: holyarrsPassword },
);
