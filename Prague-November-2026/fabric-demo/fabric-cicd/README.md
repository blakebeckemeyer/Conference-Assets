# `fabric-cicd` variant

This directory is the Prague TEST deployment variant that uses the official
`fabric-cicd` Python package, separately from both the direct REST baseline and
the Fabric deployment-pipeline/deployment-plan route.

The configuration publishes only `DataPipeline` items from the checked-in demo
artifact into the TEST workspace. Orphan cleanup is disabled, so unrelated TEST
items—including the promoted deployment plan—cannot be removed.

```powershell
az login --tenant 35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c
az account show
python -m venv .fabric-cicd-venv
.\.fabric-cicd-venv\Scripts\python.exe -m pip install -r .\Prague-November-2026\fabric-demo\fabric-cicd\requirements.txt
.\.fabric-cicd-venv\Scripts\python.exe .\Prague-November-2026\fabric-demo\fabric-cicd\deploy.py
```

The script refuses to write unless Azure CLI is using
`beckemeyer@sportsguy4xgmail.onmicrosoft.com` in tenant
`35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c`. It uses Azure CLI user authentication and
contains no client secret or saved token.
