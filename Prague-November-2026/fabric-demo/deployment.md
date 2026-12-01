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
- DEV item: `919aced1-0aa9-4009-aba2-45dd9bd227ec`
- TEST item: `3b2840f9-480b-49a3-ae34-39221dfaf7c8`
- DEV completed run: `53a232a7-fde1-49f6-adad-5e013cf42f06`
- TEST completed run: `fbfc5245-9eea-4022-93cb-c0f1c167d288`

The active capacity is a 60-day Microsoft-managed trial in Central US, not the
Azure F0 capacity. The dedicated Prague subscription remains the billing
boundary and contains no Fabric capacity.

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
- This repo does not claim an active Fabric deployment plan or workspace Git
  connection. Its verified definition is versioned in this folder and
  `Deploy-PragueFabricDemo.ps1` promotes it with the supported Fabric REST
  create/update-definition API. That script can optionally run the pipeline and
  records the resulting job ID/status.

## Verify

Run from the repository root after selecting the personal-tenant account:

```powershell
.\Prague-November-2026\fabric-demo\Verify-PragueFabricDemo.ps1
```

The verification queries both workspaces, compares the live Data Pipeline
definition with Git, asserts the `Generate upstream token` dependency and
`PRAGUE_DEPENDENCY_OUT_OF_ORDER` failure branch, and reports the latest completed
run. `evidence.json` records the verified IDs and runs used in the conference
run sheet.

## Safety

The Bicep under `Prague-November-2026/infra` is a future paid-capacity fallback.
Its F0 deployment was not successful because East US 2 on-demand quota is zero.
Do not rerun F0 creation for the active demo.
