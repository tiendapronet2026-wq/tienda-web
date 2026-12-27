# Prepara o revisa el entorno de Tienda Pro en cualquier PC con Windows. Guia: docs/RECUPERACION.md
#   powershell -ExecutionPolicy Bypass -File scripts\entorno\preparar.ps1             solo revisa
#   powershell -ExecutionPolicy Bypass -File scripts\entorno\preparar.ps1 -Instalar   instala lo que falte (gratis, con winget)
# No pide ni guarda claves, no usa rutas fijas y no toca otros proyectos.
param([switch]$Instalar)
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$faltan = 0
function Test-Herramienta($Nombre, $Id) {
  $c = Get-Command $Nombre -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $c -and $Nombre -eq 'gitleaks') { $c = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Gitleaks*" -Recurse -Filter gitleaks.exe -ErrorAction SilentlyContinue | Select-Object -First 1 }
  if ($c) { Write-Output "OK     $Nombre"; return }
  if ($Instalar) {
    Write-Output "...    instalando $Nombre ($Id)"
    winget install --id $Id --exact --source winget --silent --accept-package-agreements --accept-source-agreements --disable-interactivity | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Output "OK     $Nombre instalado (abrir una terminal nueva)"; return }
  }
  $script:faltan++
  Write-Output "FALTA  $Nombre  ->  winget install --id $Id --exact --source winget"
}
Test-Herramienta 'git' 'Git.Git'
Test-Herramienta 'gh' 'GitHub.cli'
Test-Herramienta 'node' 'OpenJS.NodeJS.LTS'
Test-Herramienta 'gitleaks' 'Gitleaks.Gitleaks'

if (Get-Command node -ErrorAction SilentlyContinue) {
  $v = [int]((node --version) -replace '^v(\d+).*', '$1')
  if ($v -lt 22) { $faltan++; Write-Output "FALTA  Node 22 o superior (hay $v)" } else { Write-Output "OK     Node $v" }
}
if (Get-Command gh -ErrorAction SilentlyContinue) {
  $permiso = gh repo view tiendapronet2026-wq/tienda-web --json viewerPermission --jq .viewerPermission
  if ($permiso -in 'WRITE', 'MAINTAIN', 'ADMIN') { Write-Output "OK     GitHub con permiso de escritura" }
  else { Write-Output "AVISO  GitHub sin permiso de escritura en tienda-web (permiso actual: $permiso)" }
}
if ($raiz -match 'OneDrive') { Write-Output "AVISO  La copia esta dentro de OneDrive: node_modules se sincroniza y es lento. Conviene clonar fuera." }
$libre = [math]::Round((Get-PSDrive ($raiz.Substring(0, 1))).Free / 1GB)
if ($libre -lt 5) { Write-Output "AVISO  Quedan $libre GB libres" } else { Write-Output "OK     $libre GB libres" }
if (Test-Path (Join-Path $raiz '.env.local')) { Write-Output "OK     .env.local presente (no se lee su contenido)" }
else { Write-Output "AVISO  Falta .env.local: copiar .env.example y completar para usar la tienda en local" }

if ($faltan) { Write-Output "Faltan $faltan requisito(s)."; exit 1 }
Write-Output "Listo. Siguiente paso: npm run verificar"
exit 0
