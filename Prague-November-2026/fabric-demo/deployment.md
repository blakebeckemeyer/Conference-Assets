# Prague Fabric CI/CD deployment contract

## Scope

The active demo uses the tenant's 60-day Fabric Trial capacity in Central US and
contains one synthetic Data Pipeline. It uses no external source, lakehouse data,
Spark, notebook, warehouse, AI, or paid Azure capacity.

- DEV workspace: `5636e08d-7543-4c45-9366-ffdd5dee0fb2`
- TEST workspace: `f5337ef0-3bbe-4ae2-a293-49028c04068a`
- Deployment direction: DEV to TEST
- Git item root: `Prague-November-2026/fabric-demo`
- Repository branch: `blakebeckemeyer-prague-fabric-demo`

## Dependency validation

`Prague Dependency Demo` contains two ordered activities:

1. `Generate upstream token` sets `generatedToken` to `PRAGUE-2026`.
2. `Validate dependency order` explicitly depends on that activity succeeding.
   It runs a one-second wait when the token is valid and a `Fail` activity with
   code `PRAGUE_DEPENDENCY_OUT_OF_ORDER` otherwise.

The invalid token default proves why the downstream step must run after the
upstream generator. Do not remove the `dependsOn` edge or replace the empty
default merely to make the pipeline visually simpler.

## Deployment mechanisms

- **Fabric deployment plans** orchestrate existing Fabric deployment-pipeline
  operations. They do not replace those operations and are intentionally not
  claimed as used here.
- **The `fabric-cicd` Python package** deploys REST-supported Fabric items from
  Git-backed definitions. It is a separate automation option, not a deployment
  plan feature.
- This demo's verified live promotion uses a Fabric deployment pipeline through
  the REST API. The DEV workspace is also connected to this Git branch/folder.

## Safety

The Bicep under `Prague-November-2026/infra` is a future paid-capacity fallback.
Its F0 deployment was not successful because East US 2 on-demand quota is zero.
Do not rerun F0 creation for the active demo.
