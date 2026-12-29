# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_all

datas = [('C:/Users/fluff/Downloads/BloxRox/index.html', '.'), ('C:/Users/fluff/Downloads/BloxRox/game.html', '.'), ('C:/Users/fluff/Downloads/BloxRox/studio.html', '.'), ('C:/Users/fluff/Downloads/BloxRox/style.css', '.'), ('C:/Users/fluff/Downloads/BloxRox/app.js', '.'), ('C:/Users/fluff/Downloads/BloxRox/theme.js', '.'), ('C:/Users/fluff/Downloads/BloxRox/world3d.js', '.'), ('C:/Users/fluff/Downloads/BloxRox/game-page.js', '.'), ('C:/Users/fluff/Downloads/BloxRox/studio.js', '.'), ('C:/Users/fluff/Downloads/BloxRox/start_bloxrox.py', '.'), ('C:/Users/fluff/Downloads/BloxRox/game.py', '.'), ('C:/Users/fluff/Downloads/BloxRox/studio.py', '.'), ('C:/Users/fluff/Downloads/BloxRox/assets', 'assets'), ('C:/Users/fluff/Downloads/BloxRox/vendor', 'vendor')]
binaries = []
hiddenimports = ['webview.platforms.edgechromium', 'webview.platforms.winforms']
tmp_ret = collect_all('webview')
datas += tmp_ret[0]; binaries += tmp_ret[1]; hiddenimports += tmp_ret[2]


a = Analysis(
    ['../game.py'],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='BloxRox-Game',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
