# Atualiza o Clinical Dents a partir do GitHub: baixa o código novo, gera o instalador e instala.
# Uso: clique com o botão direito > "Executar com o PowerShell" (ou rode na pasta do projeto).
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host 'Baixando a versão mais nova do GitHub...'
# Este PC só recebe atualizações. Se o npm mexeu em algum arquivo (ex.: package-lock.json), a mudança
# é guardada com git stash (nada se perde) antes de baixar a versão nova.
git stash push --quiet
git pull --ff-only

Write-Host 'Instalando dependências e gerando o instalador...'
npm install
npm run dist

$versao = (Get-Content package.json -Raw | ConvertFrom-Json).version
$instalador = "dist\Clinical-Dents-Setup-$versao.exe"
if (-not (Test-Path $instalador)) { $instalador = "dist\Clinical Dents Setup $versao.exe" }
Write-Host "Instalando a versão $versao..."
Stop-Process -Name 'Clinical Dents' -ErrorAction SilentlyContinue
Start-Process -FilePath $instalador -ArgumentList '/S' -Wait
Write-Host "Pronto: Clinical Dents $versao instalado. Seus dados não foram alterados."
