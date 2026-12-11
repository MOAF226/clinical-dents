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
if ($LASTEXITCODE -ne 0) { throw 'Falhou ao compilar.' }
# Cria o release antes: o electron-builder envia os arquivos em paralelo e, sem release, às vezes cria dois ao mesmo tempo.
# No PowerShell 5.1 a saída de erro de um programa vira erro fatal com 'Stop': consulta com 'Continue'.
$ErrorActionPreference = 'Continue'
gh release view "v$versao" -R MOAF226/clinical-dents-atualizacoes 2>&1 | Out-Null
$existe = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'
if (-not $existe) {
  gh release create "v$versao" -R MOAF226/clinical-dents-atualizacoes --title "Clinical Dents $versao" --notes "Versão $versao do Clinical Dents."
  if ($LASTEXITCODE -ne 0) { Remove-Item Env:GH_TOKEN; throw 'Não consegui criar o release no GitHub.' }
}
npx electron-builder --win --publish always
$saida = $LASTEXITCODE
Remove-Item Env:GH_TOKEN
if ($saida -ne 0) { throw "Falhou ao publicar (código $saida). Nada foi publicado." }
$ErrorActionPreference = 'Continue'
gh release view "v$versao" -R MOAF226/clinical-dents-atualizacoes 2>&1 | Out-Null
$ok = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'
if (-not $ok) { throw "O release v$versao não apareceu no GitHub." }
Write-Host "Pronto: a versão $versao está publicada. Os computadores atualizam sozinhos em até 4 horas (ou ao abrir)."
