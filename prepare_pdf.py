"""Prepare one explicitly selected PDF locally for the reader's import_pdf MCP tool."""
import argparse
from pathlib import Path
from base64 import b64encode
from hashlib import sha256
import json
import fitz
from PIL import Image
from io import BytesIO

def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(',',':')).encode()

def preview(page):
    scale=min(1440/page.rect.width,2100/page.rect.height)
    pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csRGB)
    image=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
    spans=[]
    for block in page.get_text('rawdict',flags=fitz.TEXTFLAGS_RAWDICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks']:
        for line in block.get('lines',[]):
            for s in line['spans']:
                chars=s['chars']
                if not chars: continue
                x,y,r,b=s['bbox']
                spans.append([round(x,1),round(y,1),round(r-x,1),round(b-y,1),
                              ''.join(c['c'] for c in chars),
                              [round((c['bbox'][0]+c['bbox'][2])/2,1) for c in chars]])
    obj=dict(page=page.number+1,width=page.rect.width,height=page.rect.height,spans=spans)
    for quality in [88,76,62,52,42,34,25]:
        if quality<60:
            image=image.resize((int(image.width*.83),int(image.height*.83)),Image.Resampling.LANCZOS)
        buf=BytesIO()
        image.save(buf,'WEBP',quality=quality,method=4)
        obj['image']=b64encode(buf.getvalue()).decode('ascii')
        data=encode(obj)
        if len(data)<=165000:
            return data
    raise ValueError(f'page {page.number+1} too large')

def prepare(path,subject,title,out):
    raw=path.read_bytes()
    if not 4<len(raw)<=24*1024*1024 or b'%PDF-' not in raw[:1024]:
        raise ValueError('Expected a PDF up to 24 MiB')
    with fitz.open(stream=raw,filetype='pdf') as pdf:
        if pdf.needs_pass or not 1<=len(pdf)<=300:
            raise ValueError('Expected 1 to 300 unencrypted pages')
        if not 0<len(subject.strip())<=32 or not 0<len(title.strip())<=100:
            raise ValueError('Invalid subject or title')
        start=dict(action='start',filename=path.name,subject=subject,title=title,
                   bytes=len(raw),pages=len(pdf),fingerprint=sha256(raw).hexdigest())
        out.mkdir(parents=True,exist_ok=True)
        if any(out.iterdir()):
            raise ValueError("Use a new or empty private output directory")
        for i,offset in enumerate(range(0,len(raw),98304)):
            (out/f'{i}.part').write_bytes(b64encode(raw[offset:offset+98304]))
        parts=i+1
        for page in pdf:
            (out/f'{parts+page.number}.part').write_bytes(b64encode(preview(page)))
        (out/'start.json').write_bytes(encode(start))
        print(title,parts,'original parts,',len(pdf),'pages',start['fingerprint'])

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pdf',type=Path)
    parser.add_argument('subject')
    parser.add_argument('title')
    parser.add_argument('out',type=Path)
    a=parser.parse_args()
    prepare(a.pdf,a.subject,a.title,a.out)
