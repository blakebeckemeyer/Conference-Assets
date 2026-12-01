# Prague Fabric demo paid-capacity fallback

This Bicep template is retained as a reproducible paid-capacity fallback. The
active conference demo uses a Microsoft-managed 60-day Fabric Trial capacity in
Central US, so it does not deploy this template or incur Azure Fabric capacity
charges.

The approved defaults are:

- Subscription: `2ac72e1f-9c2b-4e7d-8d86-dd58092270a0`
- Resource group: `rg-prague-fabric-demo`
- Region: `eastus2`
- Capacity: `praguefabricdemo`, SKU `F0`
- Capacity administrator: the signed-in personal demo account

Validate before deployment:

```powershell
az account set --subscription 2ac72e1f-9c2b-4e7d-8d86-dd58092270a0
az deployment sub what-if `
  --name prague-fabric-demo `
  --location eastus2 `
  --template-file .\Prague-November-2026\infra\fabric-demo.bicep `
  --parameters capacityAdministrators='["beckemeyer@sportsguy4xgmail.onmicrosoft.com"]'
```

Deploy only if the active trial cannot be used and a reviewed on-demand quota is
available. Pause or delete the capacity immediately after rehearsal:

```powershell
az deployment sub create `
  --name prague-fabric-demo `
  --location eastus2 `
  --template-file .\Prague-November-2026\infra\fabric-demo.bicep `
  --parameters capacityAdministrators='["beckemeyer@sportsguy4xgmail.onmicrosoft.com"]'
```

F0 has no provisioned hourly capacity rate, but usage can still generate on-demand Fabric charges. The demo is limited to small Data Factory and OneLake activity; Spark, AI, warehouse, and Copilot workloads are excluded.

The trial-path implementation is in `..\fabric-demo`. The active `Deploy-PragueFabricDemo.ps1`
script writes the checked-in Data Pipeline definition to the TEST workspace with
Fabric REST and can run the dependency check. The initial East US 2 F0 deployment
was intentionally stopped by the provider because the subscription's on-demand
enabled-capacity quota was zero; no F0 capacity was created.
