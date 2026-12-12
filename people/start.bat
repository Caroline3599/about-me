@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title 人物志

set "NODE_EXE="
for %%I in (node.exe) do if not "%%~$PATH:I"=="" set "NODE_EXE=%%~$PATH:I"
if not defined NODE_EXE if exist "D:\new app\nodejs\node.exe" set "NODE_EXE=D:\new app\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if defined NODE_EXE goto runnode

python -c "import sys" >nul 2>nul
if not errorlevel 1 goto runpython
goto noruntime

:runnode
echo 正在用 Node.js 启动「人物志」……
echo 浏览器会自动打开 http://127.0.0.1:8765/
echo.
"%NODE_EXE%" "%~dp0server.js"
goto done

:runpython
echo 正在用 Python 启动「人物志」……
echo 浏览器会自动打开 http://127.0.0.1:8765/
echo.
python "%~dp0server.py"
goto done

:done
echo.
echo 服务已停止。数据都已保存在 data 和 photos 文件夹里。
echo 按任意键关闭这个窗口。
pause >nul
exit /b 0

:noruntime
echo.
echo 〔没有找到 Node.js 或 Python，无法启动〕
echo.
echo 解决办法：安装 Node.js（https://nodejs.org 下载 LTS 版，一路点下一步），
echo 装完重新双击本文件夹里的 start.bat 就可以了。
echo.
echo 按任意键关闭这个窗口。
pause >nul
exit /b 1