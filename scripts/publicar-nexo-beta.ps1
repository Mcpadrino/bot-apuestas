#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [ValidateRange(1, 2147483647)] [int] $PullRequest,
    [Parameter(Mandatory)] [ValidatePattern('^[a-f0-9]{40}$')] [string] $Sha,
    [switch] $SoloValidar
)

$ErrorActionPreference = 'Stop'
$branch = 'nexo/beta'
$aliasBeta = 'bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app'
$project = 'prj_rC4RoE3qRae9G2TjuBMPEFTQNXl9'
$team = 'team_0AIfeL3eS5K01wPu43xgv1xs'
$repoId = 1446507677
$github = 'https://api.github.com/repos/Mcpadrino/bot-apuestas'
$headers = @{ Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' }
$checkName = 'Pruebas Nexo Beta'
$ref = [uri]::EscapeDataString($branch)

function Get-GitHub([string] $Path) {
    Invoke-RestMethod -Uri ($github + $Path) -Headers $headers -TimeoutSec 30
}

function Confirm-BetaHead {
    if ((Get-GitHub "/branches/$ref").commit.sha -cne $Sha) {
        throw 'El SHA solicitado ya no es la cabecera actual de nexo/beta.'
    }
}

function Invoke-Vercel([string] $Method, [string] $Path, [hashtable] $Body) {
    $cliArgs = @('api', $Path, '--method', $Method, '--raw', '--scope', 'ambarcake', '--query', "teamId=$team")
    # Capture the response, including on errors. Never print environment variable payloads.
    $reply = if ($null -eq $Body) {
        & vercel @cliArgs 2>&1
    } else {
        $json = $Body | ConvertTo-Json -Depth 8 -Compress
        $json | & vercel @cliArgs --input - 2>&1
    }
    if ($LASTEXITCODE -ne 0) { throw "Vercel rechazó $Method $Path. Revisa la sesión de Vercel CLI y la configuración del proyecto." }
    try { ($reply -join "`n") | ConvertFrom-Json -Depth 30 }
    catch { throw "Vercel devolvió una respuesta inesperada a $Method $Path." }
}

function Confirm-Deployment($Deployment) {
    $shaPublicado = $Deployment.gitSource.sha ?? $Deployment.meta.githubCommitSha
    $ramaPublicada = $Deployment.gitSource.ref ?? $Deployment.meta.githubCommitRef
    $projectId = $Deployment.projectId ?? $Deployment.project.id
    if ($projectId -cne $project -or $Deployment.target -notin @($null, 'preview') -or
        $shaPublicado -cne $Sha -or $ramaPublicada -cne $branch) {
        throw 'Vercel devolvió un despliegue fuera del proyecto, rama, entorno o SHA aprobados.'
    }
}

Confirm-BetaHead
$pr = Get-GitHub "/pulls/$PullRequest"
if (!$pr.merged -or $pr.base.ref -cne $branch -or $pr.base.repo.id -ne $repoId -or
    $pr.merge_commit_sha -cne $Sha -or $pr.merged_by.type -cne 'User') {
    throw 'El SHA debe ser el resultado exacto de un pull request revisado e integrado en nexo/beta por una persona.'
}

$rules = @(Get-GitHub "/rules/branches/$ref")
$checksRule = @($rules | Where-Object type -EQ 'required_status_checks')
$requiredCheck = @($checksRule.parameters.required_status_checks | Where-Object {
    $_.context -ceq $checkName -and $_.integration_id -eq 15368
})
if ('pull_request' -notin $rules.type -or 'non_fast_forward' -notin $rules.type -or
    'deletion' -notin $rules.type -or !$requiredCheck.Count -or
    $true -notin $checksRule.parameters.strict_required_status_checks_policy) {
    throw 'La rama beta debe exigir pull requests y la prueba actualizada de GitHub Actions.'
}

$workflow = Get-GitHub "/actions/workflows/nexo-beta-ci.yml/runs?event=push&head_sha=$Sha"
$run = $workflow.workflow_runs | Where-Object {
    $_.head_branch -ceq $branch -and $_.head_sha -ceq $Sha
} | Sort-Object run_number -Descending | Select-Object -First 1
if ($run.conclusion -cne 'success') { throw 'Las pruebas del SHA integrado aún no han terminado con éxito.' }
$jobs = Get-GitHub "/actions/runs/$($run.id)/attempts/$($run.run_attempt)/jobs"
if (!($jobs.jobs | Where-Object { $_.name -ceq $checkName -and $_.conclusion -ceq 'success' })) {
    throw 'La prueba requerida debe haberse ejecutado con éxito en el último intento.'
}

$config = Get-GitHub "/contents/telegram/vercel.json?ref=$Sha"
$configJson = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($config.content)) | ConvertFrom-Json
if ($configJson.git.deploymentEnabled.$branch -isnot [bool] -or $configJson.git.deploymentEnabled.$branch) {
    throw 'La versión integrada debe mantener desactivado el despliegue automático de Vercel para nexo/beta.'
}
Write-Output "GitHub validado. PR #$PullRequest, SHA $Sha, ejecución $($run.id)."
if ($SoloValidar) { return }

$settings = Invoke-Vercel GET "/v9/projects/$project"
if ($settings.id -cne $project -or $settings.accountId -cne $team -or $settings.rootDirectory -cne 'telegram' -or
    $settings.link.repoId -ne $repoId -or $settings.link.productionBranch -cne 'main') {
    throw 'La vinculación de Vercel no coincide con bot-apuestas-telegram.'
}

$envs = (Invoke-Vercel GET "/v10/projects/$project/env?decrypt=false").envs
$betaOnly = @($envs | Where-Object { $_.gitBranch -ceq $branch -and @($_.target).Count -eq 1 -and $_.target[0] -ceq 'preview' })
$pin = @($betaOnly | Where-Object key -CEQ 'NEXO_V1_COMMIT')
$fixedHost = @($betaOnly | Where-Object key -CEQ 'NEXO_V1_HOST')
$service = @($envs | Where-Object { $_.key -ceq 'NEXO_V1_SERVICE_KEY' -and (!$_.gitBranch -or $_.gitBranch -ceq $branch) })
if ($pin.Count -ne 1 -or $fixedHost.Count -ne 1 -or $fixedHost[0].value -cne $aliasBeta -or
    $service.Count -ne 1 -or $service[0].gitBranch -cne $branch -or @($service[0].target).Count -ne 1 -or
    $service[0].target[0] -cne 'preview' -or $service[0].type -cne 'sensitive') {
    throw 'Revisa el alias, el SHA y la clave Sensitive de Preview exclusivos de nexo/beta.'
}

Confirm-BetaHead
if ($pin[0].value -cne $Sha) {
    $null = Invoke-Vercel PATCH "/v10/projects/$project/env/$($pin[0].id)" @{ value = $Sha }
}
Confirm-BetaHead
$deployment = Invoke-Vercel POST '/v13/deployments?forceNew=1' @{
    name = 'bot-apuestas-telegram'
    project = $project
    gitSource = @{ type = 'github'; repoId = $repoId; ref = $branch; sha = $Sha }
}
if ($deployment.id -cnotmatch '^dpl_[a-zA-Z0-9]+$') { throw 'No se obtuvo un ID de despliegue de Vercel.' }
Write-Output "Vercel aceptó el despliegue Preview $($deployment.id)."

$deadline = [DateTime]::UtcNow.AddMinutes(12)
do {
    $status = Invoke-Vercel GET "/v13/deployments/$($deployment.id)?withGitRepoInfo=true"
    Confirm-Deployment $status
    if ($status.readyState -in @('ERROR', 'CANCELED')) { throw "El despliegue terminó en $($status.readyState)." }
    if ($status.readyState -ceq 'READY') {
        $resolved = Invoke-Vercel GET "/v13/deployments/${aliasBeta}?withGitRepoInfo=true"
        if ($resolved.id -ceq $deployment.id) { break }
    }
    Start-Sleep -Seconds 8
} while ([DateTime]::UtcNow -lt $deadline)
if ($resolved.id -cne $deployment.id) { throw 'Vercel no confirmó el alias estable para este despliegue.' }

$access = Invoke-RestMethod -Method POST -Uri "https://$aliasBeta/api/web" -ContentType 'application/json' `
    -Body '{"op":"nexo_config"}' -TimeoutSec 30
if ($access.disponible -ne $true) { throw 'El alias responde, pero Supabase Auth no está habilitado.' }
Write-Output "Preview operativo https://$aliasBeta · $Sha"
