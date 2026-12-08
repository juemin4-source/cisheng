# Fail closed before using HDC. A USB serial, network device or forwarded phone is not a smoke target.
param([Parameter(Mandatory=$true)][string] $Target)
$ErrorActionPreference = 'Stop'
if ($Target -notmatch '^127\.0\.0\.1:([0-9]{1,5})$') { throw 'Scene471 accepts only a local emulator at 127.0.0.1:PORT.' }
$port = [int]$matches[1]
if ($port -lt 1 -or $port -gt 65535) { throw 'Invalid local emulator port.' }
$listener = @(Get-NetTCPConnection -LocalPort $port -State Listen | Where-Object { $_.LocalAddress -in @('127.0.0.1','0.0.0.0','::') })
$owners = @($listener | Select-Object -ExpandProperty OwningProcess -Unique)
if ($owners.Count -ne 1) { throw 'Cannot identify one local emulator listener. No device action taken.' }
$name = (Get-Process -Id $owners[0]).ProcessName
if ($name -notmatch '^(?:qemu-system-[a-z0-9_-]+|HEmu(?:lator)?|Emulator)$') {
  throw "Port $port belongs to '$name', not a recognized emulator. Forwarded devices are not accepted."
}
