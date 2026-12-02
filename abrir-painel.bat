@echo off
chcp 65001 >nul
cd /d "%~dp0"
title devputo / estudio

where py >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [!] Python nao encontrado. A voz do estudio precisa dele.
  echo.
  choice /m " Instalar o Python 3.12 agora pelo winget"
  if errorlevel 2 goto painel
  winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
  echo.
  echo  Python instalado. Feche esta janela e abra o abrir-painel.bat de novo.
  pause
  exit /b
)

py -c "import edge_tts" >nul 2>nul
if errorlevel 1 (
  echo  Instalando a voz ^(edge-tts^) e o leitor da concorrencia ^(yt-dlp^)...
  py -m pip install --user edge-tts yt-dlp
)

:painel
echo.
echo  Abrindo o painel em http://localhost:4321  (feche esta janela pra desligar)
echo.
start "" cmd /c "timeout /t 3 >nul & start http://localhost:4321"
call npm run painel
pause
