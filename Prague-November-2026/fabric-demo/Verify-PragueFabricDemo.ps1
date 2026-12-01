[CmdletBinding()]
param(
    [string]$DevWorkspaceId = '5636e08d-7543-4c45-9366-ffdd5dee0fb2',
    [string]$TestWorkspaceId = 'f5337ef0-3bbe-4ae2-a293-49028c04068a',
    [string]$TenantId = '35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c',
    [string]$DeploymentPipelineId = '0dfc69fe-030b-4e6b-bf8f-4057799ed4c2',
    [string]$DevelopmentStageId = '8ead1e32-5e26-48a2-8a5e-47c9324f2610',
    [string]$TestStageId = '71faf0f9-1c69-459d-aceb-c6eb83561a74',
    [string]$DeploymentPlanId = '645e1b68-2bb1-40e4-8ff6-5c2a8e7b1cf6',
    [string]$PipelineOperationId = 'a1817358-7549-48f5-a3c0-7ea7c89b6445'
)

$ErrorActionPreference = 'Stop'
$fabricApi = 'https://api.fabric.microsoft.com/v1'
$displayName = 'Prague Dependency Demo'
$expectedPath = Join-Path $PSScriptRoot 'Prague Dependency Demo.DataPipeline\pipeline-content.json'
$expected = Get-Content $expectedPath -Raw | ConvertFrom-Json
$expectedJson = $expected | ConvertTo-Json -Depth 50 -Compress

$account = az account show --output json | ConvertFrom-Json
if (
    $account.tenantId -ne $TenantId -or
    $account.user.name -ne 'beckemeyer@sportsguy4xgmail.onmicrosoft.com'
) {
    throw "Wrong Azure CLI identity. Expected the Prague personal account in tenant $TenantId."
}

$accessToken = az account get-access-token `
    --tenant $TenantId `
    --resource 'https://api.fabric.microsoft.com' `
    --query accessToken `
    --output tsv
if ([string]::IsNullOrWhiteSpace($accessToken)) {
    throw 'Unable to acquire a Microsoft Fabric access token. Sign in with az login before verification.'
}

$headers = @{
    Authorization = "Bearer $accessToken"
    'x-ms-fabric-skill' = 'deployment-pipelines-authoring-cli'
}

$environments = @(
    @{ name = 'DEV'; workspaceId = $DevWorkspaceId }
    @{ name = 'TEST'; workspaceId = $TestWorkspaceId }
)

$results = foreach ($environment in $environments) {
    $itemsUri = "$fabricApi/workspaces/$($environment.workspaceId)/items"
    $items = Invoke-RestMethod -Method Get -Uri $itemsUri -Headers $headers
    $item = $items.value | Where-Object {
        $_.displayName -eq $displayName -and $_.type -eq 'DataPipeline'
    } | Select-Object -First 1

    if (-not $item) {
        throw "$($environment.name) is missing the $displayName pipeline."
    }

    $definition = Invoke-RestMethod `
        -Method Post `
        -Uri "$itemsUri/$($item.id)/getDefinition" `
        -Headers $headers `
        -ContentType 'application/json' `
        -Body '{}'

    $contentPart = $definition.definition.parts |
        Where-Object path -EQ 'pipeline-content.json' |
        Select-Object -First 1
    $actual = [Text.Encoding]::UTF8.GetString(
        [Convert]::FromBase64String($contentPart.payload)
    ) | ConvertFrom-Json
    $actualJson = $actual | ConvertTo-Json -Depth 50 -Compress

    $generator = $actual.properties.activities |
        Where-Object name -EQ 'Generate upstream token'
    $validator = $actual.properties.activities |
        Where-Object name -EQ 'Validate dependency order'
    $dependsOnGenerator = @($validator.dependsOn).Where({
        $_.activity -eq 'Generate upstream token' -and
        $_.dependencyConditions -contains 'Succeeded'
    }).Count -eq 1
    $hasFailureCode = @(
        $validator.typeProperties.ifFalseActivities
    ).Where({
        $_.type -eq 'Fail' -and
        $_.typeProperties.errorCode -eq 'PRAGUE_DEPENDENCY_OUT_OF_ORDER'
    }).Count -eq 1

    if ($actualJson -ne $expectedJson -or -not $dependsOnGenerator -or -not $hasFailureCode) {
        throw "$($environment.name) does not match the checked-in dependency-safe definition."
    }

    $jobs = Invoke-RestMethod `
        -Method Get `
        -Uri "$itemsUri/$($item.id)/jobs/instances" `
        -Headers $headers
    $latestCompleted = $jobs.value |
        Where-Object status -EQ 'Completed' |
        Sort-Object startTimeUtc -Descending |
        Select-Object -First 1

    [ordered]@{
        environment = $environment.name
        workspaceId = $environment.workspaceId
        itemId = $item.id
        itemUrl = "https://app.fabric.microsoft.com/groups/$($environment.workspaceId)/pipelines/$($item.id)?experience=fabric-developer"
        definitionMatchesGit = $true
        dependencyEdgeVerified = $dependsOnGenerator
        failureBranchVerified = $hasFailureCode
        latestCompletedRun = $latestCompleted.id
        latestCompletedRunStartedUtc = $latestCompleted.startTimeUtc
        latestCompletedRunEndedUtc = $latestCompleted.endTimeUtc
    }
}

$pipeline = Invoke-RestMethod `
    -Method Get `
    -Uri "$fabricApi/deploymentPipelines/$DeploymentPipelineId" `
    -Headers $headers
$devStage = Invoke-RestMethod `
    -Method Get `
    -Uri "$fabricApi/deploymentPipelines/$DeploymentPipelineId/stages/$DevelopmentStageId" `
    -Headers $headers
$testStage = Invoke-RestMethod `
    -Method Get `
    -Uri "$fabricApi/deploymentPipelines/$DeploymentPipelineId/stages/$TestStageId" `
    -Headers $headers
$deploymentPlan = Invoke-RestMethod `
    -Method Get `
    -Uri "$fabricApi/workspaces/$DevWorkspaceId/items/$DeploymentPlanId" `
    -Headers $headers
$operation = Invoke-RestMethod `
    -Method Get `
    -Uri "$fabricApi/deploymentPipelines/$DeploymentPipelineId/operations/$PipelineOperationId" `
    -Headers $headers

if (
    $pipeline.displayName -ne 'Prague Fabric DEV to TEST' -or
    $devStage.workspaceId -ne $DevWorkspaceId -or
    $testStage.workspaceId -ne $TestWorkspaceId -or
    $deploymentPlan.type -ne 'DeploymentPlan' -or
    $operation.status -ne 'Succeeded'
) {
    throw 'The deployment-pipeline/deployment-plan route does not match the verified evidence.'
}

$fabricCicdRoot = Join-Path $PSScriptRoot 'fabric-cicd'
$deployConfig = Get-Content (Join-Path $fabricCicdRoot 'deploy.yml') -Raw
$requirements = Get-Content (Join-Path $fabricCicdRoot 'requirements.txt') -Raw
if (
    $requirements -notmatch 'fabric-cicd==1\.4\.0' -or
    $deployConfig -notmatch "workspace_id:\s*""$TestWorkspaceId""" -or
    $deployConfig -notmatch 'skip:\s*true'
) {
    throw 'The fabric-cicd variant is missing its pinned package, TEST target, or safe orphan cleanup setting.'
}

@{
    verifiedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
    environments = $results
    deploymentPipeline = [ordered]@{
        id = $pipeline.id
        displayName = $pipeline.displayName
        developmentStageId = $devStage.id
        developmentWorkspaceId = $devStage.workspaceId
        testStageId = $testStage.id
        testWorkspaceId = $testStage.workspaceId
    }
    deploymentPlan = [ordered]@{
        id = $deploymentPlan.id
        displayName = $deploymentPlan.displayName
        operationId = $operation.id
        operationStatus = $operation.status
        executionPlanSteps = @($operation.executionPlan.steps).Count
    }
    fabricCicd = [ordered]@{
        package = 'fabric-cicd==1.4.0'
        targetWorkspaceId = $TestWorkspaceId
        orphanCleanup = 'disabled'
    }
} | ConvertTo-Json -Depth 8
