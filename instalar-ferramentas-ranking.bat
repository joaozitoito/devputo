@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Instala no seu Claude Code as ferramentas do video do ranking (as que servem pro estudio).
echo Tudo gratis e de codigo aberto. Precisa de Node e Git instalados.
echo.
where git >nul 2>nul || (echo Falta o Git: https://git-scm.com/download/win & pause & exit /b 1)
set SK=%USERPROFILE%\.claude\skills
if not exist "%SK%" mkdir "%SK%"
set TMPR=%TEMP%\devputo-repos
if exist "%TMPR%" rmdir /s /q "%TMPR%"
mkdir "%TMPR%"

echo [1/5] ffmpeg-skill: corta silencio, legenda, reenquadra (42 ferramentas de FFmpeg)
call npx -y ffmpeg-skill

echo [2/5] instagram-agent-skill: roteiro de reel, legenda, nota do gancho, humanizador (sem API, sem login)
git clone -q --depth 1 https://github.com/Jakeschincariol/instagram-agent-skill "%TMPR%\ig"
for /d %%D in ("%TMPR%\ig\skills\ig-*") do xcopy /e /i /q /y "%%D" "%SK%\%%~nxD" >nul
if not exist "%SK%\ig-reel\templates" xcopy /e /i /q /y "%TMPR%\ig\templates" "%SK%\ig-templates" >nul

echo [3/5] claude-animated-shorts: skill de short animado em 3D com Remotion (o mesmo stack do estudio)
if not exist "%SK%\cartoon-3d-short" git clone -q --depth 1 https://github.com/mromidev/claude-animated-shorts "%SK%\cartoon-3d-short"

echo [4/5] hyperframes (HeyGen): video escrito em HTML, render em MP4
call npx -y skills add heygen-com/hyperframes

echo [5/5] agent-browser: navegador que a IA controla
call npm install -g agent-browser && call agent-browser install

echo.
echo Pronto. Faltam 2 que nao instalam por aqui:
echo  - claude-seo: abra o Claude Code e rode
echo      /plugin marketplace add AgriciDaniel/claude-seo
echo      /plugin install claude-seo@agricidaniel-claude-seo
echo  - t3code (aprovar o agente pelo celular): baixe o app em https://github.com/pingdotgg/t3code
echo.
echo Regra do estudio: o agent-browser NAO e usado pra postar nem mexer em Instagram/TikTok/YouTube pelo site (contra os termos). Postagem continua so pelas APIs oficiais.
pause
