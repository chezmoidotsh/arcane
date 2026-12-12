# `catalog/pulumi/`

Shared Pulumi packages consumed by the stacks in `fleet/*/*/pulumi/` and `fleet/base/pulumi/`: `components/`
(`ComponentResource` packages), `lib/` (plain helpers) and `sdks/` (local provider SDKs).

## One pnpm workspace

The repo is a **pnpm workspace** (`pnpm-workspace.yaml` + root `package.json`) covering `catalog/pulumi/{lib,components/*,sdks/*}`,
every `fleet/{clusters,hosts}/*/pulumi` and `fleet/base/pulumi`. Every stack declares `runtime.options.packagemanager: pnpm`
in its `Pulumi.yaml`, so `pulumi up`/`pulumi preview` install dependencies with pnpm and resolve the workspace the same
way a developer does:

```sh
pnpm install -r   # installs + links every package in the workspace
pnpm typecheck    # tsc --noEmit across all of them
```

## Protocols

- **`workspace:*`** for shared packages of this directory (components, `lib`, `sdks`):

  ```json
  "@chezmoi.sh/pulumi-cluster-vault": "workspace:*"
  ```

- **`catalog:`** for third-party versions shared by several packages (`@pulumi/*` providers, `typescript`, test tooling).
  The versions live once, in the `catalog:` section of `pnpm-workspace.yaml`; bump them there.
