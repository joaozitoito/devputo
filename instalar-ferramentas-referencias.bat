@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Ferramentas que apareceram nos Reels de referencia e servem pro estudio.
echo Precisa do Claude Code instalado (comando claude no terminal).
echo.
where claude >nul 2>nul || (echo Falta o Claude Code no PATH. & pause & exit /b 1)

echo [1/3] claude-video (/watch): o Claude assiste video com transcricao. Serve pra analisar referencia sozinho.
call claude plugin marketplace add bradautomates/claude-video
call claude plugin install watch@claude-video

echo [2/3] context-mode: segura o contexto do Claude Code (menos token por sessao)
call claude plugin marketplace add mksglu/context-mode
call claude plugin install context-mode@context-mode

echo [3/3] Blender MCP (opcional): o Claude monta modelo 3D no Blender pras esquetes.
echo     So funciona com o Blender e o uv instalados. Pra instalar depois:
echo       claude mcp add blender uvx mcp-for-blender
echo.
echo Se algum comando acima falhar, abra o Claude Code e rode:
echo   /plugin marketplace add bradautomates/claude-video   e   /plugin install watch@claude-video
echo   /plugin marketplace add mksglu/context-mode          e   /plugin install context-mode@context-mode
echo Depois reinicie o Claude Code.
pause
