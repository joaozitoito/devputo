@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Colocando os esquetes prontos (esquetes\*.json) na fila...
node estudio\esquete-roteiro.mjs --pronto esquetes/startup.json esquetes/escala.json
echo.
echo Pronto. No painel eles aparecem como roteiro: clica em produzir em cada um.
pause
