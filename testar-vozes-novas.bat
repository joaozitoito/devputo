@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
set HF_HUB_DISABLE_SYMLINKS_WARNING=1
echo Teste das vozes novas (Chatterbox). Instala num ambiente separado (.venv-voz): nao mexe no resto do estudio.
echo Na primeira vez baixa uns GB (torch + modelo de voz). Pode demorar.
echo.
if not exist .venv-voz (
  py -3.11 -m venv .venv-voz 2>nul || py -3.10 -m venv .venv-voz 2>nul || python -m venv .venv-voz
)
call .venv-voz\Scripts\activate.bat
python --version
python -m pip install --upgrade pip >nul
rem setuptools<81: a marca d'agua do Chatterbox (perth) ainda usa o pkg_resources, que saiu do setuptools 81+
pip install chatterbox-tts edge-tts soundfile "setuptools<81"
if errorlevel 1 (
  echo.
  echo Deu erro na instalacao. Copia o texto acima e manda pro Claude.
  pause
  exit /b 1
)
python estudio\vozes-novas.py
start "" "out\vozes-novas"
pause
