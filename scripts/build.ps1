param([string] $Studio = $env:DEVECO_STUDIO_HOME)
$ErrorActionPreference = 'Stop'
if (!$Studio) { $Studio = 'G:\Huawei\DevEco Studio' }
if (!(Test-Path -LiteralPath "$Studio/tools/hvigor/bin/hvigorw.js")) { throw 'DevEco Studio not found. Pass its installation directory with -Studio.' }
$env:DEVECO_SDK_HOME = "$Studio/sdk"
$env:NODE_HOME = "$Studio/tools/node"
$env:JAVA_HOME = "$Studio/jbr"
Push-Location (Join-Path $PSScriptRoot '..')
try {
  & "$Studio/tools/node/node.exe" "$Studio/tools/hvigor/bin/hvigorw.js" assembleHap --mode module -p product=default -p module=entry@default -p buildMode=debug --no-daemon
  exit $LASTEXITCODE
} finally { Pop-Location }
