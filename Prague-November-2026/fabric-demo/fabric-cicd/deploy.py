"""Deploy the checked-in Prague Data Pipeline with the official fabric-cicd package."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import requests
from azure.identity import AzureCliCredential
from fabric_cicd import deploy_with_config

TENANT_ID = "35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c"
ACCOUNT = "beckemeyer@sportsguy4xgmail.onmicrosoft.com"
TARGET_WORKSPACE_ID = "f5337ef0-3bbe-4ae2-a293-49028c04068a"
CONFIG_PATH = Path(__file__).resolve().with_name("deploy.yml")
FABRIC_API = "https://api.fabric.microsoft.com/v1"
DISPLAY_NAME = "Prague Dependency Demo"


def verify_account() -> None:
    az = shutil.which("az.cmd") or shutil.which("az")
    if not az:
        raise RuntimeError("Azure CLI was not found on PATH.")
    account = json.loads(
        subprocess.check_output(
            [az, "account", "show", "--output", "json"], text=True
        )
    )
    if account["tenantId"].lower() != TENANT_ID or account["user"]["name"].lower() != ACCOUNT:
        raise RuntimeError(
            f"Wrong Azure CLI identity. Expected {ACCOUNT} in tenant {TENANT_ID}; "
            f"found {account['user']['name']} in {account['tenantId']}."
        )


def find_target_item(credential: AzureCliCredential) -> dict:
    token = credential.get_token("https://api.fabric.microsoft.com/.default").token
    response = requests.get(
        f"{FABRIC_API}/workspaces/{TARGET_WORKSPACE_ID}/items",
        headers={
            "Authorization": f"Bearer {token}",
            "x-ms-fabric-skill": "git-integration-operations-cli",
        },
        timeout=30,
    )
    response.raise_for_status()
    matches = [
        item
        for item in response.json()["value"]
        if item["displayName"] == DISPLAY_NAME and item["type"] == "DataPipeline"
    ]
    if len(matches) != 1:
        raise RuntimeError(f"Expected one target DataPipeline, found {len(matches)}.")
    return matches[0]


def main() -> None:
    verify_account()
    os.chdir(CONFIG_PATH.parent)
    credential = AzureCliCredential(tenant_id=TENANT_ID)
    deploy_with_config(
        config_file_path=str(CONFIG_PATH),
        token_credential=credential,
        environment="TEST",
    )
    item = find_target_item(credential)
    print(
        json.dumps(
            {
                "mechanism": "fabric-cicd",
                "packageVersion": "1.4.0",
                "tenantId": TENANT_ID,
                "account": ACCOUNT,
                "targetWorkspaceId": TARGET_WORKSPACE_ID,
                "targetItemId": item["id"],
                "targetItemUrl": (
                    f"https://app.fabric.microsoft.com/groups/{TARGET_WORKSPACE_ID}"
                    f"/pipelines/{item['id']}?experience=fabric-developer"
                ),
                "completedAtUtc": datetime.now(timezone.utc).isoformat(),
                "orphanCleanup": "disabled",
                "status": "Succeeded",
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
