import {
	edgeAccess,
	must,
	withHealthcheck,
} from "@chezmoi.sh/pulumi-lib";
import * as pangolin from "@pulumi/pangolin";

import { lungmenSiteId } from "../../system/pangolin";

// Public, behind Pangolin SSO: unlike the other public apps, HolyArrs drives
// downloads and writes to the media library, so it gets an edge login on top of
// its own. Only the built-in Admin role is granted.
const holyarrsResource = new pangolin.Resource("arrs-chezmoi-sh", {
	name: "HolyArrs",
	mode: "http",
	domainId: pangolin.getDomainsOutput().apply(
		(r) =>
			must(
				r.domains.find((d) => d.baseDomain === "chezmoi.sh"),
				"chezmoi.sh base domain not found in Pangolin",
			).domainId,
	),
	subdomain: "arrs",
	sso: true,
	applyRules: true,
});

new pangolin.Target(
	"arrs-chezmoi-sh-target",
	withHealthcheck.http(
		{
			resourceId: holyarrsResource.resourceId,
			siteId: lungmenSiteId,
			ip: "holyarrs.holyarrs.svc.cluster.local",
			port: 80,
		},
		{ path: "/ping" },
	),
	{ parent: holyarrsResource },
);

edgeAccess.apply("arrs-chezmoi-sh", holyarrsResource.resourceId, {
	parent: holyarrsResource,
});
