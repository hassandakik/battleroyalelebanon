"""Diagnostic only. Run with Python 3 after npm run preview:offline.
No files written. Estimates omit the decoder, validation and startup code.
"""
import base64
import gzip
import lzma
import re
import subprocess
from pathlib import Path

page = Path('dist/Lebanon-South.html').read_bytes()
start = page.index(b'<script type="module">') + len(b'<script type="module">')
end = page.index(b'</script>', start)
# Use the unwrapped common module as input even after South switched formats.
training = Path('dist/Lebanon-Training.html').read_bytes()
code = training.split(b'<script type="module">', 1)[1].split(b'</script>', 1)[0]
embedded = re.findall(rb'H4sI[A-Za-z0-9+/=]{50000,}', code)
if len(embedded) != 2 or b'id="region">' not in page[:start]:
    raise ValueError('Check the South page layout')
districts, physics = sorted(embedded, key=len)
body = code.replace(districts, b'@districts@').replace(physics, b'@physics@')
if body.replace(b'@districts@', districts).replace(b'@physics@', physics) != code:
    raise ValueError('Ambiguous payload markers')


def gzip_bytes(data):
    # Use the same zlib implementation as tests/production-package.js.
    cmd = "console.log(require('node:zlib').gzipSync(require('node:fs').readFileSync(0)).length)"
    return int(subprocess.check_output(['node', '-e', cmd], input=data))


def trial(name, data):
    choices = []
    for lc, pb in [(3, 2), (2, 0), (3, 0), (4, 0)]:
        settings = dict(id=lzma.FILTER_LZMA1, dict_size=1 << 21, lc=lc, pb=pb,
                        lp=0, mode=lzma.MODE_NORMAL, nice_len=128, mf=lzma.MF_BT4)
        packed = lzma.compress(data, format=lzma.FORMAT_ALONE, filters=[settings])
        if lzma.decompress(packed, format=lzma.FORMAT_ALONE) != data:
            raise ValueError(name)
        choices.append((len(packed), lc, pb, packed))
    size, lc, pb, best = min(choices)
    print(name, len(data), 'to', size, 'lc', lc, 'pb', pb, flush=True)
    return base64.b64encode(best)


# Retain the map, HTML, CSS and attribution. These bytes cannot boot a game.
streams = [trial('districts', gzip.decompress(base64.b64decode(districts))),
           trial('physics', gzip.decompress(base64.b64decode(physics))),
           trial('module', body)]
print('actual gzip', gzip_bytes(page))
prefix = page[:page.index(b'<script type="text/plain" id="engine"')] + b'<script type="module">'
print('estimate before decoder', gzip_bytes(prefix + b'\n'.join(streams) + page[end:]))
