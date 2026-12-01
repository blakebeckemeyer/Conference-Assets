[CmdletBinding()]
param(
    [ValidatePattern('^[0-9a-f-]{36}$')]
    [string]$WorkspaceId = 'f5337ef0-3bbe-4ae2-a293-49028c04068a',

    [string]$TenantId = '35d6f5b2-4e89-4eee-9240-aea3d5c8ab7c',

    [switch]$Run
)

$ErrorActionPreference = 'Stop'
$itemDirectory = Join-Path $PSScriptRoot 'Prague Dependency Demo.DataPipeline'
$fabricApi = 'https://api.fabric.microsoft.com/v1'
$displayName = 'Prague Dependency Demo'
$description = 'Synthetic dependency-order validation for the Prague Fabric CI/CD conference demo.'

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
    throw 'Unable to acquire a Microsoft Fabric access token. Sign in with az login before deploying.'
}

$headers = @{
    Authorization = "Bearer $accessToken"
    'x-ms-fabric-skill' = 'deployment-pipelines-authoring-cli'
}

function ConvertTo-InlineBase64 {
    param([Parameter(Mandatory)] [string]$Path)

    return [Convert]::ToBase64String(
        [Text.Encoding]::UTF8.GetBytes(
            [IO.File]::ReadAllText((Resolve-Path $Path))
        )
    )
}

$definition = @{
    parts = @(
        @{
            path = 'pipeline-content.json'
            payload = ConvertTo-InlineBase64 (Join-Path $itemDirectory 'pipeline-content.json')
            payloadType = 'InlineBase64'
        }
        @{
            path = '.platform'
            payload = ConvertTo-InlineBase64 (Join-Path $itemDirectory '.platform')
            payloadType = 'InlineBase64'
        }
    )
}

$itemsUri = "$fabricApi/workspaces/$WorkspaceId/items"
$items = Invoke-RestMethod -Method Get -Uri $itemsUri -Headers $headers
$item = $items.value | Where-Object {
    $_.displayName -eq $displayName -and $_.type -eq 'DataPipeline'
} | Select-Object -First 1

if ($item) {
    $body = @{
        displayName = $displayName
        description = $description
        definition = $definition
    } | ConvertTo-Json -Depth 10

    Invoke-RestMethod `
        -Method Post `
        -Uri "$itemsUri/$($item.id)/updateDefinition" `
        -Headers $headers `
        -ContentType 'application/json' `
        -Body $body | Out-Null

    $action = 'Updated'
} else {
    $body = @{
        displayName = $displayName
        description = $description
        type = 'DataPipeline'
        definition = $definition
    } | ConvertTo-Json -Depth 10

    $item = Invoke-RestMethod `
        -Method Post `
        -Uri $itemsUri `
        -Headers $headers `
        -ContentType 'application/json' `
        -Body $body

    $action = 'Created'
}

$result = [ordered]@{
    action = $action
    workspaceId = $WorkspaceId
    itemId = $item.id
    itemUrl = "https://app.fabric.microsoft.com/groups/$WorkspaceId/pipelines/$($item.id)?experience=fabric-developer"
}

if ($Run) {
    $jobBody = @{
        executionData = @{
            pipelineName = $displayName
            OwnerUserPrincipalName = 'beckemeyer@sportsguy4xgmail.onmicrosoft.com'
            OwnerUserObjectId = '27921d39-d021-4313-8895-46c645d34e6a'
        }
    } | ConvertTo-Json -Depth 5

    $runResponse = Invoke-WebRequest `
        -Method Post `
        -Uri "$itemsUri/$($item.id)/jobs/instances?jobType=Pipeline" `
        -Headers $headers `
        -ContentType 'application/json' `
        -Body $jobBody `
        -SkipHttpErrorCheck `
        -UseBasicParsing

    if ([int]$runResponse.StatusCode -ge 300) {
        throw "Pipeline run request failed ($($runResponse.StatusCode)): $($runResponse.Content)"
    }

    $statusUri = @($runResponse.Headers.Location)[0]
    if ([string]::IsNullOrWhiteSpace($statusUri)) {
        throw 'Fabric accepted the run but did not return a job instance Location header.'
    }

    do {
        Start-Sleep -Seconds 5
        $job = Invoke-RestMethod -Method Get -Uri $statusUri -Headers $headers
    } while ($job.status -in @('NotStarted', 'InProgress'))

    $result.runId = $job.id
    $result.runStatus = $job.status
    $result.runStartedUtc = $job.startTimeUtc
    $result.runEndedUtc = $job.endTimeUtc
    $result.failureReason = $job.failureReason

    if ($job.status -ne 'Completed') {
        throw "Pipeline run did not complete successfully: $($job | ConvertTo-Json -Depth 8 -Compress)"
    }
}

$result | ConvertTo-Json -Depth 6
