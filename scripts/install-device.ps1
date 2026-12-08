# Run after validating and building the signed package for the current changes.
param([string] $Studio = $env:DEVECO_STUDIO_HOME, [string] $Target)
$ErrorActionPreference = 'Stop'
if (!$Studio) { $Studio = 'G:\Huawei\DevEco Studio' }
$hdc = Join-Path $Studio 'sdk/default/openharmony/toolchains/hdc.exe'
$targets = @(& $hdc list targets -v)
if ($LASTEXITCODE -ne 0) { throw 'Could not enumerate connected HDC devices.' }
$usb = @($targets | ForEach-Object { if ($_ -match '^\s*(\S+)\s+USB\s+Connected\b') { $Matches[1] } })
if ($Target) { $usb = @($usb | Where-Object { $_ -eq $Target }) }
if ($usb.Count -ne 1) { throw 'Expected exactly one selected USB device. Use -Target to disambiguate. No package was installed.' }
$hap = (Get-Item -LiteralPath (Join-Path $PSScriptRoot '../entry/build/default/outputs/default/entry-default-signed.hap')).FullName
$result = & $hdc -t $usb[0] install $hap
Write-Host ($result -join "`n")
if ($LASTEXITCODE -ne 0 -or ($result -join ' ') -notmatch 'install bundle successfully') { throw 'In-place install failed; the original app was not uninstalled.' }
$result = & $hdc -t $usb[0] shell aa start -a EntryAbility -b com.thislife.journal
Write-Host ($result -join "`n")
if ($LASTEXITCODE -ne 0 -or ($result -join ' ') -notmatch 'start ability successfully') { throw 'Installed, but could not confirm app launch.' }
