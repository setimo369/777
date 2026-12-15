param(
    [string[]]$Files = @()
)

$ErrorActionPreference = "Stop"
$Root = (Get-Location).Path.TrimEnd('\')
$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$RunDir = Join-Path $Root "backups\SETII-AUTO-INTEGRACION-$Timestamp"

New-Item -ItemType Directory -Path $RunDir -Force | Out-Null

$Report = [System.Collections.Generic.List[string]]::new()
$Failed = $false

$Report.Add("SETII AUTO INTEGRACION 1.1")
$Report.Add("Fecha: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
$Report.Add("Proyecto: $Root")
$Report.Add("")

Write-Host "`n=== SETII AUTO INTEGRACION 1.1 ===" -ForegroundColor Cyan

# 1. RESPALDO Y VERIFICACION SHA-256
Write-Host "`n[1/4] Respaldo verificado"

try {
    foreach ($File in $Files) {
        $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $File))
        $Prefix = $Root + '\'

        if (-not $FullPath.StartsWith($Prefix, [StringComparison]::OrdinalIgnoreCase)) {
            throw "Ruta fuera del proyecto: $File"
        }

        if (-not (Test-Path -LiteralPath $FullPath -PathType Leaf)) {
            throw "No existe el archivo: $File"
        }

        $Relative = $FullPath.Substring($Prefix.Length)
        $Destination = Join-Path $RunDir $Relative
        $DestinationDir = Split-Path $Destination -Parent

        New-Item -ItemType Directory -Path $DestinationDir -Force | Out-Null
        Copy-Item -LiteralPath $FullPath -Destination $Destination -Force

        $OriginalHash = (Get-FileHash -LiteralPath $FullPath -Algorithm SHA256).Hash
        $BackupHash = (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash

        if ($OriginalHash -ne $BackupHash) {
            throw "ERROR SHA-256: la copia no coincide con $Relative"
        }

        Write-Host "RESPALDO VERIFICADO: $Relative" -ForegroundColor Green
        $Report.Add("RESPALDO VERIFICADO: $Relative")
        $Report.Add("SHA256: $OriginalHash")
    }

    if ($Files.Count -eq 0) {
        Write-Host "Verificación sin archivos fuente seleccionados."
        $Report.Add("Respaldo fuente: no solicitado.")
    }
}
catch {
    $Failed = $true
    $Report.Add("RESPALDO: ERROR - $($_.Exception.Message)")
    Write-Host "ERROR EN RESPALDO. Se detiene el proceso." -ForegroundColor Red
}

# 2. CODIFICACION
if (-not $Failed) {
    Write-Host "`n[2/4] Encoding Guard"
    & npm.cmd run encoding:check
    $Code = $LASTEXITCODE

    if ($Code -ne 0) {
        $Failed = $true
        $Report.Add("ENCODING: ERROR ($Code)")
    } else {
        $Report.Add("ENCODING: OK")
    }
} else {
    $Report.Add("ENCODING: OMITIDO")
}

# 3. TYPESCRIPT
if (-not $Failed) {
    Write-Host "`n[3/4] TypeScript"
    & npm.cmd run lint
    $Code = $LASTEXITCODE

    if ($Code -ne 0) {
        $Failed = $true
        $Report.Add("TYPESCRIPT: ERROR ($Code)")
    } else {
        $Report.Add("TYPESCRIPT: OK")
    }
} else {
    $Report.Add("TYPESCRIPT: OMITIDO")
}

# 4. BUILD
if (-not $Failed) {
    Write-Host "`n[4/4] Build"
    & npm.cmd run build
    $Code = $LASTEXITCODE

    if ($Code -ne 0) {
        $Failed = $true
        $Report.Add("BUILD: ERROR ($Code)")
    } else {
        $Report.Add("BUILD: OK")
    }
} else {
    $Report.Add("BUILD: OMITIDO")
}

$Report.Add("")
$Report.Add("RESULTADO FINAL: $(if ($Failed) { 'ERROR' } else { 'APROBADO' })")

$ReportPath = Join-Path $RunDir "informe.txt"
$Report | Set-Content -LiteralPath $ReportPath -Encoding UTF8

Write-Host "`n=== RESULTADO FINAL ===" -ForegroundColor Cyan
Write-Host "Informe: $ReportPath"

if ($Failed) {
    Write-Host "PROCESO FALLIDO. Revisar el informe." -ForegroundColor Red
    exit 1
}

Write-Host "TODOS LOS CONTROLES APROBADOS." -ForegroundColor Green
exit 0
