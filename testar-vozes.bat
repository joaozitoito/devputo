@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
py estudio\vozes.py || python estudio\vozes.py
start "" "out\vozes"
pause
