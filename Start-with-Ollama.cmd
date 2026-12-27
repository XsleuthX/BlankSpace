@echo off
setlocal
cd /d "%~dp0"
set "BLANKSPACE_API_KEY="
set "BLANKSPACE_BASE_URL=http://127.0.0.1:11434/v1"
set "BLANKSPACE_MODEL=qwen3.5:9b"
echo Start Ollama before requesting a plan. Available models on this PC
where ollama >nul 2>&1 && ollama list
set /p "BLANKSPACE_MODEL=Enter an installed model name, or press Enter for qwen3.5:9b > "
echo In BlankSpace, choose your model under Settings.
call Start-BlankSpace.cmd
