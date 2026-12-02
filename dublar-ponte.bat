@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
set HF_HUB_DISABLE_SYMLINKS_WARNING=1
echo Dublagem + render do video da ponte (dev x Codex x Claude).
echo Com o Chatterbox leva uns 20 min no processador. Pra testar rapido: dublar-ponte.bat --edge
echo.
if not exist .venv-voz (
  echo Rode o testar-vozes-novas.bat uma vez antes: ele instala o Chatterbox.
  pause
  exit /b 1
)
call .venv-voz\Scripts\activate.bat
python estudio\dublar-ponte.py %*
if errorlevel 1 (
  echo.
  echo Deu erro na dublagem. Copia o texto acima e manda pro Claude.
  pause
  exit /b 1
)
echo.
echo Renderizando o video 3D (pode levar uns minutos)...
call npx remotion render remotion/index.jsx Teste3D out\ponte-dev-x-codex.mp4 --gl=angle --crf=20 --audio-bitrate=192k --concurrency=2
if errorlevel 1 (
  echo.
  echo O render falhou. Copia as ultimas linhas e manda pro Claude.
  pause
  exit /b 1
)
start "" "out\ponte-dev-x-codex.mp4"
pause
