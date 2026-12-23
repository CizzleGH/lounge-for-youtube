param([switch]$BundleVoice, [switch]$GitHubUpdates)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location -LiteralPath $project
try {
    $cargo = Get-Command cargo.exe -ErrorAction SilentlyContinue
    if (!$cargo -and (Test-Path '.work\cargo\bin\cargo.exe')) {
        $env:CARGO_HOME = Join-Path $project '.work\cargo'
        $env:RUSTUP_HOME = Join-Path $project '.work\rustup'
        $env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
        $cargo = Get-Command cargo.exe
    }
    if (!$cargo) { throw 'Install Rust stable for x86_64-pc-windows-msvc and the MSVC C++ Build Tools.' }
    $features = @()
    if ($BundleVoice) {
        & "$PSScriptRoot\Install-Voice.ps1" -AppDirectory (Join-Path $project 'target\bundle')
        $features = @('--features', 'bundled-voice')
    }
    if ($GitHubUpdates) { $features += @('--features', 'github-updates') }
    & $cargo.Source build --release --locked @features
    if ($LASTEXITCODE -ne 0) { throw 'Cargo build failed.' }
    New-Item -ItemType Directory -Force dist | Out-Null
    $target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'target' }
    Copy-Item -LiteralPath (Join-Path $target 'release\lounge.exe') -Destination dist\Lounge.exe
    Write-Output "Built $project\dist\Lounge.exe"
} finally {
    Pop-Location
}

