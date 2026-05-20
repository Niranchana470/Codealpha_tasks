@echo off
setlocal

REM Mini Social Media - one-click setup for Windows
REM 1) Installs JS deps
REM 2) Attempts to rebuild better-sqlite3
REM 3) Verifies module loads
REM 4) Starts server

set PROJECT_DIR=%~dp0
cd /d "%PROJECT_DIR%"

echo ==============================
echo Mini Social - setup.bat
echo Project: %PROJECT_DIR%
echo ==============================

echo [1/4] Installing dependencies...
call npm install
if errorlevel 1 goto :fail

echo [2/4] Rebuilding better-sqlite3 (native addon)...
call npm rebuild better-sqlite3

echo [3/4] Verifying better-sqlite3 loads...
node -e "const Database=require('better-sqlite3'); const db=new Database(':memory:'); db.exec('create table t(x)'); console.log('better-sqlite3 OK');" 
if errorlevel 1 goto :fail

echo [4/4] Starting server...
start "MiniSocial" cmd /k "cd /d "%PROJECT_DIR%" && npm start"

echo.
echo DONE.
echo Open: http://localhost:3000
goto :eof

:fail
echo.
echo SETUP FAILED.
echo The native module better-sqlite3 could not be built/loaded.
echo Next manual step: install 'Build Tools for Visual Studio' with 'Desktop development with C++', then rerun setup.bat.
echo You can continue trying by running:
echo   npm install
echo   npm rebuild better-sqlite3
echo.
goto :eof

