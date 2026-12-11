param(
  [string]$Server = "opc@137.23.60.182",
  [string]$KeyPath = "",
  [string]$RemoteDir = "~/mauze-api",
  [switch]$InstallDeps
)

$ErrorActionPreference = "Stop"

Write-Host "1. Building production frontend (dist/)..." -ForegroundColor Cyan
& .\node_modules\.bin\vite.cmd build
if ($LASTEXITCODE -ne 0) { throw "Vite build failed." }

$tarFile = Join-Path $env:TEMP "mauze-oracle-deploy.tar.gz"
if (Test-Path $tarFile) { Remove-Item -Force $tarFile }

Write-Host "2. Packaging dist/, server/, lib/, api/, prisma/, scripts/mauze-whatsapp-bot.js, package.json..." -ForegroundColor Cyan
$packPaths = @("dist", "server", "lib", "api", "prisma", "scripts/mauze-whatsapp-bot.js", "package.json", "package-lock.json")
tar -czf $tarFile @packPaths
if ($LASTEXITCODE -ne 0) { throw "Failed to create deployment archive." }

$sshArgs = @("-o", "StrictHostKeyChecking=accept-new")
if ($KeyPath) {
  $sshArgs += @("-i", $KeyPath)
}

Write-Host "3. Uploading package to $Server..." -ForegroundColor Cyan
& scp @sshArgs $tarFile "${Server}:/tmp/mauze-oracle-deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "SCP upload failed." }

Write-Host "4. Extracting on Oracle VPS and restarting PM2..." -ForegroundColor Cyan
$installStep = if ($InstallDeps) { "npm install --legacy-peer-deps --ignore-scripts && " } else { "" }
$remoteCmd = "mkdir -p $RemoteDir && tar -xzf /tmp/mauze-oracle-deploy.tar.gz -C $RemoteDir && rm -f /tmp/mauze-oracle-deploy.tar.gz && cp -f $RemoteDir/scripts/mauze-whatsapp-bot.js ~/mauze-bot/mauze-whatsapp-bot.js && cd $RemoteDir && ${installStep}pm2 restart mauze-oracle-api --update-env && pm2 restart mauze-bot --update-env && pm2 save"
& ssh @sshArgs $Server $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "Remote deployment command failed." }

Remove-Item -Force -ErrorAction SilentlyContinue $tarFile
Write-Host "Done! Live at https://137-23-60-182.sslip.io" -ForegroundColor Green
