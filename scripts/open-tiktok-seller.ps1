$ErrorActionPreference = 'Stop'
$chromePath = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
if (-not (Test-Path -LiteralPath $chromePath)) { throw 'Chrome is not installed at the standard path.' }
try {
    $null = Invoke-RestMethod -Uri 'http://127.0.0.1:9332/json/version' -TimeoutSec 2
    Write-Host 'Seller connection window is already running. Open the Smart Promotion page in that window.'
    return
} catch { }
$projectRoot = Split-Path -Parent $PSScriptRoot
$sellerProfile = Join-Path $projectRoot '.local\chrome-seller'
# The user must see this interactive window to complete login and verification.
Start-Process -FilePath $chromePath -ArgumentList @('--remote-debugging-address=127.0.0.1', '--remote-debugging-port=9332', ('--user-data-dir="' + $sellerProfile + '"'), '--no-first-run', '--no-default-browser-check', '--new-window', 'https://seller-es.tiktok.com/promotion/program-center/smart-program/register')
