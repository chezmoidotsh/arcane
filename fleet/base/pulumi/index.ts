// Resources are created by importing the modules; only what another project reads is exported (StackReference).
//
// Renamed from the chezmoi-sh-infra project with `pulumi state move`: the logical names, the types and the parent
// chains must stay as they are, or the moved resources get replaced. Moving a file never changes a URN.
//
// stack/config.ts          every input of the program
// stack/platform/             the parent OCI compartment `chezmoi.sh`
// stack/access/groups.ts          the Pocket-Id groups shared by every cluster
import "./stack/platform/oci";
import "./stack/access/groups";

export { adminGroupId, familleGroupId, maisonGroupId } from "./stack/access/groups";
export { chezmoiShCompartmentId } from "./stack/platform/oci";
