@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22.18 or newer, then run this launcher again.
 pause
 exit /b 1
)
set "PORT=4177"
set "BLANKSPACE_ALLOWED_ORIGIN="
set "BLANKSPACE_ACCESS_TOKEN="
if not exist "dist\index.html" (
 echo Building BlankSpace before starting the planner...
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
echo Open Settings in BlankSpace and select OpenAI. The connection test uses a small paid API request.
echo Keep this window open. Press Ctrl+C to stop BlankSpace.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $secret=$null; try { if ([string]::IsNullOrWhiteSpace($env:OPENAI_API_KEY)) { $secret=Read-Host 'OpenAI API key (hidden, for this session only)' -AsSecureString; if ($secret.Length -eq 0) { throw 'No API key entered.' }; $env:OPENAI_API_KEY=[System.Net.NetworkCredential]::new('', $secret).Password }; node server.mjs --open; exit $LASTEXITCODE } finally { Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue; if ($null -ne $secret) { $secret.Dispose() } }"
if not errorlevel 1 exit /b 0
:failed
echo BlankSpace could not start. Check the message above.
pause
exit /b 1
