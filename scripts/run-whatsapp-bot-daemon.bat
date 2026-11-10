@echo off
title Mauze Tahfeez WhatsApp Bot 24/7 Super-Daemon
setlocal EnableDelayedExpansion

:: Force project root directory
cd /d "%~dp0.."
set "PROJECT_ROOT=%CD%"

:: Setup logs
if not exist "%PROJECT_ROOT%\logs" mkdir "%PROJECT_ROOT%\logs"
set "DAEMON_LOG=%PROJECT_ROOT%\logs\daemon.log"
set "BOT_LOG=%PROJECT_ROOT%\logs\whatsapp-bot.log"

:: Locate Node.js executable reliably
set "NODE_EXE=node"
if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"

:: Rotate daemon log if > 5MB
if exist "%DAEMON_LOG%" (
    for %%F in ("%DAEMON_LOG%") do (
        if %%~zF GTR 5242880 (
            move /y "%DAEMON_LOG%" "%DAEMON_LOG%.old" >nul 2>&1
        )
    )
)

echo ========================================================================= >> "%DAEMON_LOG%"
echo [%date% %time%] [DAEMON-START] Mauze Tahfeez WhatsApp Bot Super-Daemon active >> "%DAEMON_LOG%"
echo [%date% %time%] [DAEMON] Root Directory: %PROJECT_ROOT% >> "%DAEMON_LOG%"
echo [%date% %time%] [DAEMON] Node Executable: %NODE_EXE% >> "%DAEMON_LOG%"
echo ========================================================================= >> "%DAEMON_LOG%"

:: Initial wait for network interfaces
ping 127.0.0.1 -n 3 >nul 2>&1

:LOOP
:: Rotate bot log if > 5MB
if exist "%BOT_LOG%" (
    for %%F in ("%BOT_LOG%") do (
        if %%~zF GTR 5242880 (
            move /y "%BOT_LOG%" "%BOT_LOG%.old" >nul 2>&1
        )
    )
)

:: Rotate daemon log if > 5MB
if exist "%DAEMON_LOG%" (
    for %%F in ("%DAEMON_LOG%") do (
        if %%~zF GTR 5242880 (
            move /y "%DAEMON_LOG%" "%DAEMON_LOG%.old" >nul 2>&1
        )
    )
)

:: Check if the bot is already running and listening on port 2785
netstat -ano | findstr :2785 | findstr LISTENING >nul 2>&1
if %errorlevel% equ 0 (
    ping 127.0.0.1 -n 11 >nul 2>&1
    goto LOOP
)

echo [%date% %time%] [DAEMON] Launching Mauze Tahfeez WhatsApp Bot Engine... >> "%DAEMON_LOG%"

call "%NODE_EXE%" --max-old-space-size=2048 "scripts\mauze-whatsapp-bot.js"

echo [%date% %time%] [DAEMON-WARNING] Bot process exited. Auto-restarting in 5 seconds... >> "%DAEMON_LOG%"
ping 127.0.0.1 -n 6 >nul 2>&1
goto LOOP
