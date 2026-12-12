// Resources are created by importing the modules; only the stack outputs are exported.
import "./stack/platform/oci-compartment";
import "./stack/platform/network";
import "./stack/platform/instance";
import "./stack/storage/backup-b2";
import "./stack/access/dns";
import "./stack/access/tailscale";
import "./stack/access/oidc";
import "./stack/nix-secrets";

export { backupsBucketName } from "./stack/storage/backup-b2";
export { publicIp } from "./stack/platform/instance";
