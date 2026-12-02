@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
set HF_HUB_DISABLE_SYMLINKS_WARNING=1
echo Instala o OmniVoice (o motor de voz do VoiceStudio) num ambiente separado (.venv-omni).
echo Nao mexe no Chatterbox nem no resto do estudio. Na primeira vez baixa alguns GB.
echo.
if not exist .venv-omni (
  py -3.11 -m venv .venv-omni 2>nul || py -3.10 -m venv .venv-omni 2>nul || python -m venv .venv-omni
)
call .venv-omni\Scripts\activate.bat
python --version
python -m pip install --upgrade pip >nul
pip install omnivoice edge-tts soundfile librosa
if errorlevel 1 (
  echo.
  echo Deu erro na instalacao. Copia o texto acima e manda pro Claude.
  pause
  exit /b 1
)
echo.
echo Gerando uma fala de teste por personagem...
python estudio\testar-omnivoice.py
start "" "out\vozes-omnivoice"
pause
