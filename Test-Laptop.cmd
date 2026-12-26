@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)" || goto missing
if not exist node_modules (
  call npm ci --no-audit --no-fund || goto failed
)
if not exist node_modules\playwright\package.json goto deps
call npm run preview:offline || goto failed
node tests/release.js || goto failed
echo Keep Edge visible and the laptop plugged in. Each pair takes about 27 minutes.
echo Press Ctrl+C to stop. Interrupted results cannot qualify.
set "first=0"
if /i "%~1"=="matrix" goto matrix
node tools/desktop.js Auto webgpu
set "first=%errorlevel%"
node tools/desktop.js Auto webgl || goto failed
goto finished
:matrix
for %%Q in (Low Medium High) do (
  for %%A in (webgpu webgl) do (
    node tools/desktop.js %%Q %%A || set "first=1"
  )
)
:finished
if not "%first%"=="0" goto failed
echo Checks finished. Review the reports in test-results with the physical device.
pause
exit /b 0
:deps
echo Dependencies incomplete. Use a fresh checkout to preserve the existing installation.
goto failed
:missing
echo Node.js 24 or newer and npm are needed.
:failed
echo Tests incomplete or failed. Review the messages above and any reports in test-results.
pause
exit /b 1
