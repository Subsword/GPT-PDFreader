from pathlib import Path
import fitz, numpy as np
from PIL import Image
out=Path('outputs/v15.5')
def image(page,scale=2):
    pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False)
    return np.frombuffer(pix.samples,np.uint8).reshape(pix.height,pix.width,3)
with fitz.open(out/'geometry.pdf') as doc:
    assert len(doc)==4
    sheet=Image.new('RGB',(930,930),'#cccccc')
    for page in doc:
        arr=image(page,4)
        h,w,_=arr.shape
        def strip(x,y):
            return arr[round(h*y)-45:round(h*y)+45,round(w*x)]
        def thick(x,y):
            return (strip(x,y).min(axis=1)<190).sum()
        for y in [.23,.41,.6,.8]:
            line=arr[round(h*y)]
            colored=np.where((line.min(axis=1)<239)&(np.arange(w)>.11*w)&(np.arange(w)<.89*w))[0]
            assert abs(colored[0]-w*.15)<40 and abs(colored[-1]-w*.85)<40,(page.number,y,colored)
        for x in [.2,.5,.8]:
            assert abs(thick(x,.23)-4*72/25.4)<2
            assert np.abs(strip(x,.23)[45].astype(int)-[228,66,66]).max()<3
        assert thick(.8,.41)>thick(.2,.41)*2
        assert abs(int(strip(.5,.8)[45,2])-185)<5
        thumbnail=Image.fromarray(arr)
        thumbnail.thumbnail((450,450))
        sheet.paste(thumbnail,(10+page.number%2*460,10+page.number//2*460))
        print('PASS rotation',page.rotation,'crop, position, RGB, ballpoint 1 mm, pressure, highlighter')
    sheet.save(out/'geometry.png')
with fitz.open('dist/client/notes.pdf') as src,fitz.open(out/'synthetic-notes.pdf') as notes:
    assert len(src)==len(notes)==18
    for i,p in enumerate(notes):
        a=image(src[i]);b=image(p)
        diff=np.max(np.abs(a.astype(int)-b),axis=2)>15
        rows=np.where(diff)[0]
        if i not in [0,6]:
            assert not diff.any()
            continue
        assert diff.any()
        if i==6:
            assert abs((rows.max()+rows.min())/2-.365*len(a))<2
            assert abs(rows.max()-rows.min()+1-.6*72/25.4*2)<2
        else:
            for y in [.23,.41,.6,.8]:
                assert diff[round(len(a)*y)].sum()>a.shape[1]*.5
            thumb=Image.fromarray(b)
            thumb.thumbnail((440,620))
            thumb.save(out/'page.png')
    print('PASS reopened 18 pages, marks on 1 and 7 only, all other page pixels unchanged')
