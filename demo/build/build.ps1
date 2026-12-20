$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
function Invoke-FilmStep {
    param([string] $ScriptName)
    python -X utf8 $ScriptName
    if ($LASTEXITCODE -ne 0) { throw "Film stage failed in $ScriptName" }
}
New-Item -ItemType Directory -Path cache -Force | Out-Null
Invoke-FilmStep inspect_stock.py
if (-not (Test-Path -LiteralPath cache/Inter.ttf)) {
    $archive = npm.cmd pack @fontsource-variable/inter@5.3.2 --silent --pack-destination cache
    if ($LASTEXITCODE -ne 0) { throw "Could not fetch Inter" }
    tar -xf "cache/$archive" -C cache package/files/inter-latin-wght-normal.woff2
    python -c "from fontTools.ttLib import TTFont; f=TTFont('cache/package/files/inter-latin-wght-normal.woff2');f.flavor=None;f.save('cache/Inter.ttf')"
    if ($LASTEXITCODE -ne 0) { throw "Could not prepare Inter" }
}
Get-Content -LiteralPath bearing.sculta | & "$env:LOCALAPPDATA/Programs/Sculta/sculta.cmd" eval --strict --scene --out cache/bearing.obj
if ($LASTEXITCODE -ne 0) { throw "Invalid bearing geometry" }
Invoke-FilmStep plates.py
Invoke-FilmStep capture.py
Invoke-FilmStep calibration.py
Invoke-FilmStep voice.py
Invoke-FilmStep mix.py
Invoke-FilmStep film.py
Invoke-FilmStep review.py
