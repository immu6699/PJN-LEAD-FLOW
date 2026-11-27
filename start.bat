@echo off
title PJN LEADFLOW Launcher
echo ============================================================
echo               PJN LEADFLOW PLATFORM LAUNCHER
echo ============================================================
echo.
echo Launching Backend (Port 5000) and Frontend (Port 3000)...
echo.

start "PJN LeadFlow - Backend Server (:5000)" cmd /k "cd /d %~dp0backend && npm run dev"
start "PJN LeadFlow - Frontend Client (:3000)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo [SUCCESS] Backend and Frontend servers have been launched in separate windows!
echo.
echo - Backend API:     http://localhost:5000
echo - Health Check:    http://localhost:5000/health
echo - Web Application: http://localhost:3000
echo.
echo Default Admin Credentials:
echo   Email:    admin@pjntechnologies.com
echo   Password: admin123
echo ============================================================
echo Keep the server windows open while using the application.
echo You can close this launcher window now.
pause
