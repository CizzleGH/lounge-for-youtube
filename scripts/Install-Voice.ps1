param([string]$AppDirectory = (Join-Path $PSScriptRoot '..\dist'))
$ErrorActionPreference = 'Stop'
$pack = Join-Path $AppDirectory 'voice'
New-Item -ItemType Directory -Force $pack | Out-Null
$stage = Join-Path ([IO.Path]::GetTempPath()) ("lounge-voice-" + [guid]::NewGuid())
New-Item -ItemType Directory $stage | Out-Null
function Get-CheckedFile($url, $name, $hash) {
    $file = Join-Path $stage $name
    curl.exe --fail --location --retry 2 --silent --show-error $url -o $file
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash $file).Hash -ne $hash) {
        throw "Download or checksum failed for $name"
    }
    return $file
}
try {
    $archive = Get-CheckedFile 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.2/whisper-bin-x64.zip' 'engine.zip' 'b1514ebc099765e39fa37eb780b92a140a94c86bb0b3b3d98226b38825979732'
    $model = Get-CheckedFile 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en-q5_1.bin' 'ggml-tiny.en-q5_1.bin' 'c77c5766f1cef09b6b7d47f21b546cbddd4157886b3b5d6d4f709e91e66c7c2b'
    Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $stage 'engine')
    $cli = Get-ChildItem (Join-Path $stage 'engine') -Recurse -Filter whisper-cli.exe | Select-Object -First 1
    if (!$cli) { throw 'Whisper CLI missing from release archive.' }
    Copy-Item -LiteralPath $cli.FullName -Destination $pack
    Get-ChildItem $cli.Directory -Filter '*.dll' | Copy-Item -Destination $pack
    Copy-Item -LiteralPath $model -Destination $pack
    Write-Output "Installed local English voice search in $pack"
} finally {
    $resolved = (Resolve-Path $stage).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and [IO.Path]::GetFileName($resolved) -match '^lounge-voice-[0-9a-f-]{36}$') {
        Remove-Item -LiteralPath $resolved -Force -Recurse
    }
}
