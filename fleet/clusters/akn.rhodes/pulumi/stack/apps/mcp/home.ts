import * as pocketid from "@axnic/pulumi-pocket-id";
import { vaultSecretMetadata } from "@chezmoi.sh/pulumi-lib";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";
import * as vault from "@pulumi/vault";

import { adminGroupId } from "../../config";

// Upstream IdP client of the mcp-home vMCP embedded authorization server. The client ID is hardcoded in
// apps/mcp/home.virtualmcpserver.yaml, the secret and the HMAC key are read from Vault by
// apps/mcp/home.auth.externalsecret.yaml. Group-restricted to admins: the tools write the inventory.
export const mcpHomeOidcClient = new pocketid.OidcClient("mcp-home", {
	clientId: "42d496e9-4016-4c98-9549-808d572f8a78",
	allowedUserGroupIds: [adminGroupId],
	name: "MCP home",
	description: "Outils MCP de la maison",
	callbackUrls: ["https://home.mcp.chezmoi.sh/oauth/callback"],
	isPublic: false,
	pkceEnabled: true,
	logoutCallbackUrls: [],
	requiresPushedAuthorizationRequests: false,
	requiresReauthentication: false,
	skipConsent: false,
});

const mcpHomeOidcSecret = new pocketid.OidcClientSecret("mcp-home-secret", {
	clientId: mcpHomeOidcClient.id,
});

new vault.kv.SecretV2(
	"mcp-home-oidc-client-vault-secret",
	{
		mount: "rhodes.akn",
		name: "mcp/home/oidc-client",
		dataJson: pulumi.jsonStringify({
			client_id: mcpHomeOidcClient.id,
			client_secret: mcpHomeOidcSecret.secret,
		}),
		customMetadata: {
			data: {
				description: "mcp-home vMCP OIDC client (Pocket-Id)",
				application: "mcp",
				...vaultSecretMetadata(mcpHomeOidcSecret),
			},
		},
	},
	{ parent: mcpHomeOidcSecret },
);

const mcpHomeHmac = new random.RandomPassword("password-mcp-home-hmac", {
	length: 64,
	special: false,
});

new vault.kv.SecretV2(
	"mcp-home-auth-server-vault-secret",
	{
		mount: "rhodes.akn",
		name: "mcp/home/auth-server",
		dataJson: pulumi.jsonStringify({ hmac: mcpHomeHmac.result }),
		customMetadata: {
			data: {
				description: "mcp-home vMCP authorization server HMAC secret",
				application: "mcp",
				...vaultSecretMetadata(mcpHomeHmac),
			},
		},
	},
	{ parent: mcpHomeHmac },
);
