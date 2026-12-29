@echo off
setlocal
cd /d "%~dp0"

python -c "import PyInstaller, webview" >nul 2>nul
if errorlevel 1 (
    echo Installing BloxRox desktop build dependencies...
    python -m pip install --user -r "%~dp0requirements-build.txt"
    if errorlevel 1 (
        echo Could not install the BloxRox build dependencies.
        exit /b 1
    )
)

python -m PyInstaller --noconfirm --clean --onefile --windowed --collect-all webview --hidden-import webview.platforms.edgechromium --hidden-import webview.platforms.winforms --specpath build --name BloxRox-Game ^
    --add-data "%~dp0index.html;." ^
    --add-data "%~dp0game.html;." ^
    --add-data "%~dp0studio.html;." ^
    --add-data "%~dp0style.css;." ^
    --add-data "%~dp0app.js;." ^
    --add-data "%~dp0theme.js;." ^
    --add-data "%~dp0world3d.js;." ^
    --add-data "%~dp0game-page.js;." ^
    --add-data "%~dp0studio.js;." ^
    --add-data "%~dp0start_bloxrox.py;." ^
    --add-data "%~dp0game.py;." ^
    --add-data "%~dp0studio.py;." ^
    --add-data "%~dp0assets;assets" ^
    --add-data "%~dp0vendor;vendor" ^
    game.py
if errorlevel 1 exit /b 1

python -m PyInstaller --noconfirm --onefile --windowed --collect-all webview --hidden-import webview.platforms.edgechromium --hidden-import webview.platforms.winforms --specpath build --name BloxRox-Studio ^
    --add-data "%~dp0index.html;." ^
    --add-data "%~dp0game.html;." ^
    --add-data "%~dp0studio.html;." ^
    --add-data "%~dp0style.css;." ^
    --add-data "%~dp0app.js;." ^
    --add-data "%~dp0theme.js;." ^
    --add-data "%~dp0world3d.js;." ^
    --add-data "%~dp0game-page.js;." ^
    --add-data "%~dp0studio.js;." ^
    --add-data "%~dp0start_bloxrox.py;." ^
    --add-data "%~dp0game.py;." ^
    --add-data "%~dp0studio.py;." ^
    --add-data "%~dp0assets;assets" ^
    --add-data "%~dp0vendor;vendor" ^
    studio.py
if errorlevel 1 exit /b 1

echo.
echo Finished. Executables are in the dist folder.
endlocal
