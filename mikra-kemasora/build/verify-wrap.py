# -*- coding: utf-8 -*-
"""מריץ את `verify-package.py` כשאין `node` בנתיב: `node` מוחלף בסביבת הריצה של VS Code (ELECTRON_RUN_AS_NODE=1).
שימוש: python build/verify-wrap.py dist/<חבילה>.otzplugin"""
import os
import runpy
import subprocess
import sys

CODE = os.path.join(os.environ['LOCALAPPDATA'], 'Programs', 'Microsoft VS Code', 'Code.exe')
_orig = subprocess.run


def run(args, *a, **k):
    if isinstance(args, (list, tuple)) and args and args[0] == 'node':
        args = [CODE] + list(args[1:])
        env = dict(os.environ)
        env['ELECTRON_RUN_AS_NODE'] = '1'
        k['env'] = env
    return _orig(args, *a, **k)


subprocess.run = run
sys.argv = ['verify-package.py'] + sys.argv[1:]
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'verify-package.py'), run_name='__main__')
