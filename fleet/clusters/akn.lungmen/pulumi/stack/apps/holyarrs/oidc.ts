import * as pocketid from "@axnic/pulumi-pocket-id";
import { vaultSecretMetadata } from "@chezmoi.sh/pulumi-lib";
import * as pulumi from "@pulumi/pulumi";
import * as vault from "@pulumi/vault";

import { adminGroupId } from "../../config";

// Admin only, like the Pangolin edge login: HolyArrs drives downloads and writes
// to the media library.
const holyarrsOidcClient = new pocketid.OidcClient("holyarrs", {
	allowedUserGroupIds: [adminGroupId],
	name: "HolyArrs",
	description: "Gestionnaire de médiathèque",
	launchUrl: "https://arrs.chezmoi.sh",
	callbackUrls: ["https://arrs.chezmoi.sh/api/v1/auth/oidc/callback"],
	isPublic: false,
	pkceEnabled: true,
	logoutCallbackUrls: [],
	requiresPushedAuthorizationRequests: false,
	requiresReauthentication: false,
	skipConsent: false,
});

const holyarrsSecret = new pocketid.OidcClientSecret("holyarrs-secret", {
	clientId: holyarrsOidcClient.id,
});

new vault.kv.SecretV2(
	"holyarrs-vault-secret",
	{
		mount: "lungmen.akn",
		name: "holyarrs/auth/oidc-client",
		dataJson: pulumi.jsonStringify({
			client_id: holyarrsOidcClient.id,
			client_secret: holyarrsSecret.secret,
		}),
		customMetadata: {
			data: {
				description: "HolyArrs OIDC client",
				application: "holyarrs",
				...vaultSecretMetadata(holyarrsSecret),
			},
		},
	},
	{ parent: holyarrsSecret },
);
