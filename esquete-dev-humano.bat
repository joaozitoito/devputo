@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Colocando a esquete "Contratei um dev humano" na fila...
node estudio\esquete-roteiro.mjs --pronto esquetes/dev-humano.json
echo.
echo Pronto. No painel ela aparece como roteiro de esquete: clica em "aprovar e renderizar".
pause
