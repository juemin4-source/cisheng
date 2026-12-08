param(
  [switch] $CoreOnly,
  [switch] $Harmony,
  [string] $Esbuild = $env:ESBUILD,
  [string] $Studio = $env:DEVECO_STUDIO_HOME
)
$ErrorActionPreference = 'Stop'

function Invoke-Check([string] $Name, [scriptblock] $Command) {
  Write-Host "`n== $Name =="
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "$Name failed (exit $LASTEXITCODE)." }
}

Push-Location (Join-Path $PSScriptRoot '..')
try {
  & node -e 'if (parseInt(process.versions.node, 10) < 24) process.exit(1)'
  if ($LASTEXITCODE -ne 0) { throw 'Node.js 24 or newer is required.' }
  $tests = @(Get-ChildItem -LiteralPath 'tests' -Filter '*.test.mjs' -File | Sort-Object Name | ForEach-Object FullName)
  if (!$tests.Count) { throw 'No Node test files found.' }
  Invoke-Check 'HarmonyOS assets match Settings 01 design' { & node scripts/build-harmony-design.mjs --check }
  Invoke-Check '471 catalog matches prototype data' { & node scripts/build-scene471-catalog.mjs --check }
  Invoke-Check '471 release ledger matches measured evidence' { & node scripts/build-scene471-ledger.mjs --check }
  Invoke-Check 'Domain, storage and HTTP contracts' { & node --test @tests }
  if (!$CoreOnly) {
    Invoke-Check 'Real Web over local HTTPS' { & py -3.12 scripts/web_smoke.py }
    Invoke-Check 'Settings 01 on the real Web server' { & py -3.12 scripts/web_design_smoke.py }
    Invoke-Check 'v0.2 theme on the real Web server' { & py -3.12 scripts/web_v02_smoke.py }
    Invoke-Check 'Offline interaction prototype' {
      if ($Esbuild) { & py -3.12 scripts/static_web_smoke.py --esbuild $Esbuild }
      else { & py -3.12 scripts/static_web_smoke.py }
    }
  } else { Write-Host 'Browser checks skipped (-CoreOnly).' }
  if ($Harmony) { Invoke-Check 'HarmonyOS HAP build' { & (Join-Path $PSScriptRoot 'build.ps1') -Studio $Studio } }
  Write-Host "`nTHIS LIFE: all selected checks passed."
} finally { Pop-Location }
