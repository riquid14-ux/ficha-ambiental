#!/usr/bin/env python3
"""Normalise public copy only; preserve existing API, storage keys and code identifiers."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
files = [root/'shared/northstart-brand.ts',root/'server/api-docs.ts',root/'client/index.html']
files += [p for p in (root/'client/src').rglob('*') if p.suffix in {'.ts','.tsx','.css'}]
pattern = re.compile(r'(?<![A-Za-z0-9_$])NorthStart(?![A-Za-z0-9_$])')
changed=[]
for path in files:
    if not path.exists(): continue
    old=path.read_text()
    new=pattern.sub('North Start',old)
    if new!=old:
        path.write_text(new)
        changed.append(str(path.relative_to(root)))
print('\n'.join(changed))
