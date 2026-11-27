# PJN LEADFLOW Platform Starter (PowerShell)
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "              PJN LEADFLOW PLATFORM LAUNCHER" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$backendPath = Join-Path $PSScriptRoot "backend"
$frontendPath = Join-Path $PSScriptRoot "frontend"

Write-Host "Starting Backend on http://localhost:5000..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$backendPath'; npm run dev"

Write-Host "Starting Frontend on http://localhost:3000..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$frontendPath'; npm run dev"

Write-Host ""
Write-Host "Both services are starting!" -ForegroundColor Yellow
Write-Host "  - Backend API:     http://localhost:5000" -ForegroundColor Cyan
Write-Host "  - Health Check:    http://localhost:5000/health" -ForegroundColor Cyan
Write-Host "  - Web Application: http://localhost:3000" -ForegroundColor Cyan
Write-Host ""
Write-Host "Admin Credentials:" -ForegroundColor Yellow
Write-Host "  Email:    admin@pjntechnologies.com"
Write-Host "  Password: admin123"
Write-Host "============================================================" -ForegroundColor Cyan
