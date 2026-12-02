@echo off
cd /d "%~dp0"
echo Instalando o modo 3D do Remotion (three.js)...
call npm install @remotion/three@4.0.545 three @react-three/fiber
if errorlevel 1 (
  echo.
  echo Deu erro na instalacao. Copia o texto acima e manda pro Claude.
  pause
  exit /b 1
)
node remotion\tres\ativar-3d.mjs
echo.
echo Abrindo o Remotion Studio: escolha a composicao "Teste3D" na lista da esquerda.
call npx remotion studio remotion/index.jsx
