# Publica a versão atual para todos os computadores do consultório (atualização automática).
# Gera o instalador e envia para github.com/MOAF226/clinical-dents-atualizacoes (só instaladores).
# Precisa do GitHub CLI logado uma vez neste PC: winget install GitHub.cli ; gh auth login
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'Instale o GitHub CLI: winget install GitHub.cli' }
$env:GH_TOKEN = (gh auth token).Trim()
if (-not $env:GH_TOKEN) { throw 'Entre no GitHub CLI antes: gh auth login' }

$versao = (Get-Content package.json -Raw | ConvertFrom-Json).version
Write-Host "Publicando a versão $versao..."
npm run build
npx electron-builder --win --publish always
Remove-Item Env:GH_TOKEN
Write-Host "Pronto: a versão $versao está publicada. Os computadores atualizam sozinhos em até 4 horas (ou ao abrir)."
