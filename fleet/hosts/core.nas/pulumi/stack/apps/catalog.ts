import * as truenas from "@pulumi/truenas";

// -----------------------------------------------------------------------------
// TrueNAS SCALE Apps (nas.chezmoi.sh)
// -----------------------------------------------------------------------------
// Only the app catalog itself and two apps (`garage`, `nginx-proxy-manager`)
// are managed here, not every installed app (see ./index.ts).
//
// `version` is intentionally in `ignoreChanges` below: TrueNAS SCALE updates
// app chart versions on its own schedule via the UI, and without this,
// Pulumi would fight that by trying to pin the version back to what's in
// this file on every `pulumi up`.
//
// `values` (chart config) is NOT in `ignoreChanges`, so it's a real, live
// diff against the (broken) state -- the next `pulumi up` here will push
// `values` for real to both production apps (update-in-place, not a
// replace, but still a real redeploy). Confirm before running `up`.
//
// Every published port's `host_ips` includes both `10.0.0.31` and
// `10.128.0.6` (talosnet, see ./system/network.ts): talosnet pods need to reach
// Garage/nginx directly on that subnet, since the SDN's SNAT path drops
// forwarded return traffic due to an asymmetric conntrack-zone assignment on
// pve-01.

new truenas.Catalog("truenas-catalog", {
	preferredTrains: ["community", "stable"],
});
