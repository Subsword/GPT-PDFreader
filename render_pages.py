"""Build page previews and text coordinates from the same private PDF."""
from pathlib import Path
from base64 import b64encode
from io import BytesIO
import json
import fitz
from PIL import Image

import argparse
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--client-dir', required=True, type=Path, help='private build client output with notes.pdf')
root = parser.parse_args().client_dir
target = root / 'pages'
target.mkdir(exist_ok=True)
pdf = fitz.open(root / 'notes.pdf')
assert len(pdf) == 18
for number, page in enumerate(pdf, 1):
    spans = []
    for block in page.get_text('rawdict', flags=fitz.TEXTFLAGS_RAWDICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks']:
        for line in block.get('lines', []):
            for span in line['spans']:
                chars = span['chars']
                if not chars:
                    continue
                x, y, right, bottom = span['bbox']
                spans.append([round(x, 2), round(y, 2), round(right-x, 2), round(bottom-y, 2),
                              ''.join(c['c'] for c in chars),
                              [round((c['bbox'][0]+c['bbox'][2])/2, 2) for c in chars]])
    assert spans and len(page.get_text()) > 90
    scale = 1440 / page.rect.width
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale))
    im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    buf = BytesIO()
    im.save(buf, 'WEBP', lossless=True, method=4)
    data = dict(page=number, width=page.rect.width, height=page.rect.height,
                spans=spans, image=b64encode(buf.getvalue()).decode('ascii'))
    out = target / f'{number}.json'
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(number, out.stat().st_size)
