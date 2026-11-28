@echo off
rem Запуск проекта с встроенным в DeepSeek Harness Node.js.
rem Использование: run.cmd dev | build | test | preview
chcp 65001 >nul
setlocal

if "%~1"=="" (
  echo Использование: run.cmd ^<dev^|build^|test^|preview^>
  exit /b 1
)

set "NODE_BIN=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin"
set "PNPM_JS=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.mjs"

if exist "%NODE_BIN%\node.exe" (
  set "PATH=%NODE_BIN%;%PATH%"
  node "%PNPM_JS%" run %*
) else (
  pnpm run %*
)

endlocal