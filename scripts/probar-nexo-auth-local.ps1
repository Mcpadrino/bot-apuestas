#Requires -Version 7.0
[CmdletBinding()]
param([switch]$SoloPreparar)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$cli = @('--yes', 'supabase@3.6.0', '--agent', 'no')
$labId = 'nexo-auth-' + [Guid]::NewGuid().ToString('N').Substring(0, 10)
$lab = Join-Path ([IO.Path]::GetTempPath()) $labId
$site = 'http://127.0.0.1:3000'
$npx = (Get-Command npx.cmd -CommandType Application).Source

New-Item -ItemType Directory -Path $lab | Out-Null
& $npx @cli init --workdir $lab | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'No se pudo inicializar el laboratorio aislado.' }

$localSupabase = Join-Path $lab 'supabase'
$templatePath = Join-Path $localSupabase 'templates'
New-Item -ItemType Directory -Path $templatePath | Out-Null
$subjects = @{
    invite = 'Invitación a Nexo'
    recovery = 'Recupera tu cuenta de Nexo'
    confirmation = 'Confirma tu correo en Nexo'
}
$configPath = Join-Path $localSupabase 'config.jsonc'
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json -AsHashtable
$config.project_id = $labId
$config.auth.site_url = $site
$config.auth.additional_redirect_urls = @("$site/")
$config.auth.enable_signup = $false
$config.auth.email.enable_signup = $false
$config.auth.email.enable_confirmations = $true
$config.auth.email.max_frequency = '1s'
$config.local_smtp.enabled = $true
$config.auth.email.template = @{}
foreach ($label in $subjects.Keys) {
    Copy-Item -LiteralPath (Join-Path $repo "supabase/auth/templates/$label.html") -Destination $templatePath
    $config.auth.email.template[$label] = @{
        subject = $subjects[$label]
        content_path = "./supabase/templates/$label.html"
    }
}
$config | ConvertTo-Json -Depth 60 | Set-Content -LiteralPath $configPath -Encoding utf8
Write-Output "Laboratorio aislado preparado en $lab."
if ($SoloPreparar) { return }

$docker = Get-Command docker.exe -CommandType Application -ErrorAction SilentlyContinue
if (!$docker) { throw 'Instala Docker Desktop con WSL 2 y vuelve a ejecutar la prueba.' }
$endpoint = & $docker.Source context inspect --format '{{.Endpoints.docker.Host}}' 2>$null
if ($LASTEXITCODE -ne 0 -or "$endpoint" -notmatch '^npipe:/+\./pipe/') {
    throw 'Selecciona un contexto local de Docker Desktop.'
}
if ($env:DOCKER_HOST -and $env:DOCKER_HOST -notmatch '^npipe:/+\./pipe/') {
    throw 'Elimina el DOCKER_HOST remoto de esta sesión para usar Docker Desktop local.'
}
$engine = & $docker.Source info --format '{{.OSType}}' 2>$null
if ($LASTEXITCODE -ne 0 -or "$engine" -ne 'linux') {
    throw 'Abre Docker Desktop y espera a que esté disponible el motor de contenedores Linux.'
}

$checkout = Join-Path $repo 'telegram'
if (!(Test-Path -LiteralPath (Join-Path $checkout 'node_modules/@supabase/auth-js'))) {
    Push-Location $checkout
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'No se pudieron instalar las dependencias de prueba.' }
    } finally { Pop-Location }
}

$bindings = @(
    'NEXO_LOCAL_AUTH_URL',
    'NEXO_LOCAL_SITE_URL',
    'NEXO_LOCAL_AUTH_KEY',
    'NEXO_LOCAL_SERVICE_KEY',
    'NEXO_LOCAL_MAILPIT_URL'
)
$original = @{}
foreach ($name in $bindings) {
    $original[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
try {
    & $npx @cli start --workdir $lab --exclude realtime,storage-api,imgproxy,studio,postgres-meta,edge-runtime,logflare,vector,supavisor | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'El stack local no inició. Comprueba Docker Desktop y los puertos locales de Supabase.' }
    $machine = & $npx @cli status --workdir $lab --output json
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo consultar el estado del stack local.' }
    $settings = $machine | ConvertFrom-Json -AsHashtable
    $settings['SITE_URL'] = $site
    $names = @('API_URL','SITE_URL','PUBLISHABLE_KEY','SECRET_KEY','MAILPIT_URL')
    for ($i=0; $i -lt $bindings.Count; $i++) {
        $value = $settings[$names[$i]]
        if (!$value) { throw "El stack local no informó $($names[$i])." }
        [Environment]::SetEnvironmentVariable($bindings[$i],$value,'Process')
    }
    & node (Join-Path $checkout 'tests/real-auth-local.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'No se completó el ensayo real de Auth.' }
} finally {
    foreach ($name in $bindings) {
        [Environment]::SetEnvironmentVariable($name,$original[$name],'Process')
    }
    & $npx @cli stop --project-id $labId --workdir $lab --no-backup | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "No se pudo detener el stack aislado $labId."
    }
}
