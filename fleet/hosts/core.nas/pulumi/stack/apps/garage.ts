import * as pulumi from "@pulumi/pulumi";
import * as truenas from "@pulumi/truenas";

import {
	garageAdminToken,
	garageRpcSecret,
	garageWebUiPassword,
	garageWebUiUsername,
} from "../config";
import { zp1hs01 } from "../storage/zpools/zp1hs01";

{
	const mountPoint = zp1hs01.get("applications/truenas/fr.deuxfleurs.garage")
		.resource.mountPoint;
	new truenas.App(
		"app-garage",
		{
			appName: "garage",
			catalogApp: "garage",
			train: "community",
			values: pulumi.jsonStringify({
				TZ: "Europe/Paris",
				garage: {
					additional_envs: [],
					additional_options: [
						{
							path: ".s3_api.root_domain",
							type: "string",
							value: "s3.chezmoi.sh",
						},
						{
							path: ".s3_web.root_domain",
							type: "string",
							value: "s3.chezmoi.sh",
						},
					],
					admin_token: garageAdminToken,
					enable_web_ui_auth: true,
					region: "fr-par-1",
					replication_factor: 1,
					rpc_secret: garageRpcSecret,
					web_ui_password: garageWebUiPassword,
					web_ui_username: garageWebUiUsername,
				},
				ix_certificate_authorities: {},
				ix_certificates: {},
				ix_volumes: {
					metadata_snapshots:
						"/mnt/.ix-apps/app_mounts/garage/metadata_snapshots",
				},
				labels: [],
				network: {
					admin_port: {
						bind_mode: "published",
						host_ips: ["10.0.0.31", "10.128.0.6"],
						port_number: 3903,
					},
					networks: [
						{
							containers: [
								{
									config: {
										aliases: ["garage-api"],
									},
									name: "garage",
								},
								{
									config: {
										aliases: ["garage-ui"],
									},
									name: "web",
								},
							],
							name: "ix-nginx-proxy-manager_default",
						},
					],
					rpc_port: {
						bind_mode: "published",
						host_ips: ["10.0.0.31", "10.128.0.6"],
						port_number: 3901,
					},
					s3_port: {
						bind_mode: "published",
						host_ips: ["10.0.0.31", "10.128.0.6"],
						port_number: 3900,
					},
					s3_web_port: {
						bind_mode: "published",
						host_ips: ["10.0.0.31", "10.128.0.6"],
						port_number: 3902,
					},
					web_port: {
						bind_mode: "published",
						host_ips: ["10.0.0.31", "10.128.0.6"],
						port_number: 3904,
					},
				},
				release_name: "garage",
				resources: { limits: { cpus: 2, memory: 512 } },
				run_as: { group: 568, user: 568 },
				storage: {
					additional_storage: [],
					config: {
						host_path_config: {
							acl_enable: false,
							path: pulumi.interpolate`${mountPoint}/config`,
						},
						type: "host_path",
					},
					data: {
						host_path_config: {
							acl_enable: false,
							path: pulumi.interpolate`${mountPoint}/data`,
						},
						type: "host_path",
					},
					metadata: {
						host_path_config: {
							acl_enable: false,
							path: pulumi.interpolate`${mountPoint}/metadata`,
						},
						type: "host_path",
					},
					metadata_snapshots: {
						ix_volume_config: {
							acl_enable: false,
							dataset_name: "metadata_snapshots",
						},
						type: "ix_volume",
					},
				},
			}),
		},
		{ ignoreChanges: ["version"], retainOnDelete: true },
	);
}