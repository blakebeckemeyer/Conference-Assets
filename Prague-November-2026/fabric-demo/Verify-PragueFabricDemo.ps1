[CmdletBinding()]
param(
    [string]$DevWorkspaceId = '5636e08d-7543-4c45-9366-ffdd5dee0fb2',
    [string]$TestWorkspaceId = 'f5337ef0-3bbe-4ae2-a293-49028c04068a',
    [string]$TenantId = '35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c',
    [string]$DeploymentPipelineId = '0dfc69fe-030b-4e6b-bf8f-4057799ed4c2',
    [string]$DevelopmentStageId = '8ead1e32-5e26-48a2-8a5e-47c9324f2610',
    [string]$TestStageId = '71faf0f9-1c69-459d-aceb-c6eb83561a74',
    [string]$DeploymentPlanId = '645e1b68-2bb1-40e4-8ff6-5c2a8e7b1cf6',
    [string]$PipelineOperationId = '57784086-4e01-4af0-a25a-91b6e82c9b9d'
)

$ErrorActionPreference = 'Stop'
$fabricApi = 'https://api.fabric.microsoft.com/v1'
$displayName = 'Prague Dependency Demo'
$pipelineDefinitions = @(
    @{
        displayName = 'Prague Dependency Demo'
        relativePath = 'Prague Dependency Demo.DataPipeline\pipeline-content.json'
    },
    @{
        displayName = 'Prague Deployment Verification'
        relativePath = 'Prague Deployment Verification.DataPipeline\pipeline-content.json'
    }
)
$expectedPlanPath = Join-Path $PSScriptRoot 'Prague DEV to TEST Plan.DeploymentPlan\plan.yml'
$expectedPlan = (Get-Content $expectedPlanPath -Raw).Trim().Replace("`r`n", "`n")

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
    $verifiedDefinitions = @{}
    $itemIds = @{}
    $mainItem = $null
    $mainActual = $null

    foreach ($pipelineDefinition in $pipelineDefinitions) {
        $item = $items.value | Where-Object {
            $_.displayName -eq $pipelineDefinition.displayName -and $_.type -eq 'DataPipeline'
        } | Select-Object -First 1

        if (-not $item) {
            throw "$($environment.name) is missing the $($pipelineDefinition.displayName) pipeline."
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
        $expected = Get-Content (Join-Path $PSScriptRoot $pipelineDefinition.relativePath) -Raw |
            ConvertFrom-Json
        $expectedJson = $expected | ConvertTo-Json -Depth 50 -Compress
        $actualJson = $actual | ConvertTo-Json -Depth 50 -Compress
        $verifiedDefinitions[$pipelineDefinition.displayName] = $actualJson -eq $expectedJson
        $itemIds[$pipelineDefinition.displayName] = $item.id
        if ($pipelineDefinition.displayName -eq $displayName) {
            $mainItem = $item
            $mainActual = $actual
        }
    }

    if ($verifiedDefinitions.Values -contains $false) {
        throw "$($environment.name) has a pipeline definition that does not match Git."
    }

    $generator = $mainActual.properties.activities |
        Where-Object name -EQ 'Generate upstream token'
    $validator = $mainActual.properties.activities |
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

    if (-not $generator -or -not $dependsOnGenerator -or -not $hasFailureCode) {
        throw "$($environment.name) does not match the checked-in dependency-safe definition."
    }

    $jobs = Invoke-RestMethod `
        -Method Get `
        -Uri "$itemsUri/$($mainItem.id)/jobs/instances" `
        -Headers $headers
    $latestCompleted = $jobs.value |
        Where-Object status -EQ 'Completed' |
        Sort-Object startTimeUtc -Descending |
        Select-Object -First 1
    $verificationJobs = Invoke-RestMethod `
        -Method Get `
        -Uri "$itemsUri/$($itemIds['Prague Deployment Verification'])/jobs/instances" `
        -Headers $headers
    $latestVerification = $verificationJobs.value |
        Where-Object status -EQ 'Completed' |
        Sort-Object startTimeUtc -Descending |
        Select-Object -First 1

    if (-not $latestVerification) {
        throw "$($environment.name) has no completed Prague Deployment Verification run."
    }

    [ordered]@{
        environment = $environment.name
        workspaceId = $environment.workspaceId
        itemId = $mainItem.id
        itemUrl = "https://app.fabric.microsoft.com/groups/$($environment.workspaceId)/pipelines/$($mainItem.id)?experience=fabric-developer"
        verificationItemId = $itemIds['Prague Deployment Verification']
        verificationDefinitionMatchesGit = $verifiedDefinitions['Prague Deployment Verification']
        definitionMatchesGit = $true
        dependencyEdgeVerified = $dependsOnGenerator
        failureBranchVerified = $hasFailureCode
        latestCompletedRun = $latestCompleted.id
        latestCompletedRunStartedUtc = $latestCompleted.startTimeUtc
        latestCompletedRunEndedUtc = $latestCompleted.endTimeUtc
        latestVerificationRun = $latestVerification.id
        latestVerificationRunStartedUtc = $latestVerification.startTimeUtc
        latestVerificationRunEndedUtc = $latestVerification.endTimeUtc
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

 $planDefinition = Invoke-RestMethod `
    -Method Post `
    -Uri "$fabricApi/workspaces/$DevWorkspaceId/items/$DeploymentPlanId/getDefinition" `
    -Headers $headers `
    -ContentType 'application/json' `
    -Body '{}'
$planPart = $planDefinition.definition.parts |
    Where-Object path -EQ 'plan.yml' |
    Select-Object -First 1
$actualPlan = [Text.Encoding]::UTF8.GetString(
    [Convert]::FromBase64String($planPart.payload)
).Trim().Replace("`r`n", "`n")

if (
    $pipeline.displayName -ne 'Prague Fabric DEV to TEST' -or
    $devStage.workspaceId -ne $DevWorkspaceId -or
    $testStage.workspaceId -ne $TestWorkspaceId -or
    $deploymentPlan.type -ne 'DeploymentPlan' -or
    $actualPlan -ne $expectedPlan -or
    $operation.status -ne 'Succeeded' -or
    @($operation.executionPlan.steps).Count -lt 3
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
        deployedItems = @($operation.executionPlan.steps | ForEach-Object {
            $_.sourceAndTarget.sourceItemDisplayName
        })
    }
    fabricCicd = [ordered]@{
        package = 'fabric-cicd==1.4.0'
        targetWorkspaceId = $TestWorkspaceId
        orphanCleanup = 'disabled'
    }
} | ConvertTo-Json -Depth 8
