[CmdletBinding()]
param(
    [string]$DevWorkspaceId = '5636e08d-7543-4c45-9366-ffdd5dee0fb2',
    [string]$TestWorkspaceId = 'f5337ef0-3bbe-4ae2-a293-49028c04068a',
    [string]$TenantId = '35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c'
)

$ErrorActionPreference = 'Stop'
$fabricApi = 'https://api.fabric.microsoft.com/v1'
$displayName = 'Prague Dependency Demo'
$expectedPath = Join-Path $PSScriptRoot 'Prague Dependency Demo.DataPipeline\pipeline-content.json'
$expected = Get-Content $expectedPath -Raw | ConvertFrom-Json
$expectedJson = $expected | ConvertTo-Json -Depth 50 -Compress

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

@{
    verifiedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
    environments = $results
} | ConvertTo-Json -Depth 8
