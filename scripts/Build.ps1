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
    & $cargo.Source build --release --locked
    if ($LASTEXITCODE -ne 0) { throw 'Cargo build failed.' }
    New-Item -ItemType Directory -Force dist | Out-Null
    Copy-Item -LiteralPath target\release\lounge.exe -Destination dist\Lounge.exe
    Copy-Item -LiteralPath licenses -Destination dist -Recurse -Force
    Write-Output "Built $project\dist\Lounge.exe"
} finally {
    Pop-Location
}

