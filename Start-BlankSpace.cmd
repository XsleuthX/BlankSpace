@echo off
setlocal
cd /d "%~dp0"
set "BLANKSPACE_ALLOWED_ORIGIN="
set "BLANKSPACE_ACCESS_TOKEN="
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22.18 or newer, or open dist\index.html directly.
 pause
 exit /b 1
)
if not exist "dist\index.html" (
 echo Building the browser app once from source...
 setlocal
 set "OPENAI_API_KEY="
 set "ANTHROPIC_API_KEY="
 set "DEEPSEEK_API_KEY="
 set "BLANKSPACE_API_KEY="
 call npm ci
 if errorlevel 1 goto :failed
 call npm run build
 if errorlevel 1 goto :failed
 endlocal
)
set "PORT=4177"
echo Keep this window open. Press Ctrl+C to stop BlankSpace.
node server.mjs --open
if not errorlevel 1 exit /b 0
:failed
echo Check the error above. The standalone app also works without the server.
pause
exit /b 1
