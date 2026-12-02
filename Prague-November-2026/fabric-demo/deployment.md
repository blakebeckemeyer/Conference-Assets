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

`Prague Deployment Verification` is a separate, inexpensive Data Pipeline used
by the deployment plan. It sets a release marker, validates it, and exposes an
explicit `PRAGUE_VERIFICATION_FAILED` branch.

## Three distinct deployment mechanisms

### Baseline: direct Fabric REST

`Deploy-PragueFabricDemo.ps1` is the original baseline. It uses the supported
Fabric create/update-definition REST APIs, preserves the existing target item,
optionally runs it, and reports the resulting job status.

### Variant A: deployment pipeline + deployment plan

Pipeline `0dfc69fe-030b-4e6b-bf8f-4057799ed4c2` has Development and Test stages
assigned to the verified DEV and TEST workspaces. Deployment plan
`645e1b68-2bb1-40e4-8ff6-5c2a8e7b1cf6` now has two ordered groups:
`Release verification`, then `Prague dependency demo`. The second group runs
the verification pipeline as both a pre-deployment and post-deployment action.
Its definition is checked in at
`Prague DEV to TEST Plan.DeploymentPlan/plan.yml`.

The expanded operation `57784086-4e01-4af0-a25a-91b6e82c9b9d` deployed the
verification pipeline, dependency pipeline, and plan successfully. The two
pipeline definitions were deliberately different from TEST for this execution,
so the operation did real definition work rather than only replaying no-change
items. The Fabric operation response records deployment steps, while the saved
plan definition records the pre/post action graph. A deployment plan
**orchestrates and orders an existing deployment operation**; it does not
replace the deployment pipeline or selected items.

### Variant B: `fabric-cicd`

`fabric-cicd/deploy.yml` and `fabric-cicd/deploy.py` configure the official
`fabric-cicd` 1.4.0 Python REST automation package. The package published the
same checked-in Data Pipeline into TEST and retained target item
`3b2840f9-480b-49a3-ae34-39221dfaf7c8`. Orphan cleanup is disabled, so unrelated
items are not deleted. This package does not implement deployment plans.

All three routes are separately recorded in `evidence.json`.

## Verify

Run from the repository root after selecting the personal-tenant account:

```powershell
.\Prague-November-2026\fabric-demo\Verify-PragueFabricDemo.ps1
```

The verification queries both workspaces, compares the live Data Pipeline
definition with Git, asserts the `Generate upstream token` dependency and
`PRAGUE_DEPENDENCY_OUT_OF_ORDER` failure branch, and reports the latest completed
run. It also validates the deployment-pipeline stage assignments, deployment
plan, successful pipeline operation, and checked-in `fabric-cicd` configuration.
`evidence.json` records the verified IDs and runs used in the conference run
sheet.

## Safety

The Bicep under `Prague-November-2026/infra` is a future paid-capacity fallback.
Its F0 deployment was not successful because East US 2 on-demand quota is zero.
Do not rerun F0 creation for the active demo.
