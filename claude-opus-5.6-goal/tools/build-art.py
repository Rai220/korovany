"""Готовит assets/ из tools/art-raw: бесшовность, вырез фона, карты нормалей, WebP для компьютера и телефона.
Запуск: uv run --with pillow --with numpy python tools/build-art.py"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
R=Path(__file__).parent; RAW=R/'art-raw'; OUT=R.parent/'assets'
def src(n):
    for e in('png','jpg','jpeg','webp'):
        p=RAW/f'{n}.{e}'
        if p.exists(): return Image.open(p).convert('RGB')
def square(im):
    s=min(im.size); x=(im.width-s)//2; y=(im.height-s)//2; return im.crop((x,y,x+s,y+s))
def flat(a,k=.8):  # убираем крупные пятна света, иначе повтор бросается в глаза
    im=Image.fromarray(a.astype('uint8')); t=Image.new('RGB',(im.width*3,im.height*3)); [t.paste(im,(i*im.width,j*im.height)) for i in range(3) for j in range(3)]
    b=np.asarray(t.resize((im.width*3//4,)*2).filter(ImageFilter.GaussianBlur(im.width/28)).resize(t.size).crop((im.width,im.height,2*im.width,2*im.height))).astype('f4')
    return np.clip(a-(b-b.mean((0,1)))*k,0,255)
def seamless(a,axis,w=.12):
    n=a.shape[axis]; m=int(n*w); a=np.moveaxis(a,axis,0).astype('f4'); t=np.linspace(0,1,m)[:,None,None]; t=t*t*(3-2*t)
    c=a[:n-m].copy(); c[:m]=a[n-m:]*(1-t)+a[:m]*t; return np.moveaxis(c,0,axis)
def normal(a,st):
    g=np.asarray(Image.fromarray(a.astype('uint8')).convert('L').filter(ImageFilter.GaussianBlur(1))).astype('f4')/255
    x=(np.roll(g,1,1)-np.roll(g,-1,1))*st; y=(np.roll(g,-1,0)-np.roll(g,1,0))*st; z=np.ones_like(g); l=np.sqrt(x*x+y*y+1); return np.stack([x/l,y/l,z/l],2)*127.5+127.5
tex={}
def save(n,a,o={},q=84,size=1024):
    im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
    for d,s in(('tex',size),('tex-s',size//2)):
        (OUT/d).mkdir(parents=True,exist_ok=True); im.resize((s,s),Image.LANCZOS).save(OUT/d/f'{n}.webp',quality=q,method=6,exact=True)
    tex[n]=o
TX={'tx_grass':('grass',0),'tx_forest':('forest',0),'tx_dirt':('dirt',0),'tx_rock':('rock',0),'tx_cobble':('cobble',0),'tx_stone':('stone',3),'tx_dark':('dark',4),'tx_wood':('wood',3),'tx_logs':('logs',4),'tx_tile':('tileR',4),'tx_plaster':('plaster',0),'tx_thatch':('thatch',0),'tx_bark':('bark',4)}
SP={'sp_oak':'leafOak','sp_birch':'leafBirch','sp_spruce':'leafPine','sp_grass':'blade','sp_fern':'fern','sp_flowers':'flowers'}
def key(im,leaf=0,red=1.1,blue=.6):
    a=np.asarray(im).astype('f4'); q=np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3)]); M=np.median(q,0); m=np.minimum(a[...,0],a[...,2])-a[...,1]; M0=min(M[0],M[2])-M[1]
    al=np.clip(1-(m-6)/(M0*.92-6),0,1); a=np.clip((a-(1-al[...,None])*M)/np.maximum(al[...,None],.12),0,255); g=a[...,1]
    if leaf: a[...,0]=np.minimum(a[...,0],g*red); a[...,2]=np.minimum(a[...,2],g*blue); a*=leaf/max(1,(a.mean(2)[al>.8]).mean())
    else: sp=np.clip(np.minimum(a[...,0],a[...,2])-g,0,255)*(al<.95); a[...,0]-=sp; a[...,2]-=sp
    ys,xs=np.where(al>.5)
    if not len(xs): return a,al
    x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1; return a[y0:y1,x0:x1],al[y0:y1,x0:x1]
def box(q,k):
    for ax in(0,1):
        q=np.moveaxis(q,ax,0); p=np.pad(q,((k+1,k),(0,0)),mode='edge').cumsum(0,dtype='f8'); q=np.moveaxis((p[2*k+1:]-p[:-2*k-1])/(2*k+1),0,ax)
    return q
def bleed(a,al):
    c=np.where(al[...,None]>.6,a,0); w=(al>.6).astype('f4'); s=c.copy(); sw=w.copy()
    for k in(2,6,18,60):
        f=lambda q:box(q,k)
        bw=f(w); bc=np.stack([f(c[...,i]) for i in range(3)],2); fill=(sw<=0)&(bw>1e-4); s[fill]=bc[fill]/bw[fill][...,None]; sw[fill]=1
    mean=c[w>0].mean(0); s[sw<=0]=mean; return s
def main():
    for k,(n,st) in TX.items():
        im=src(k)
        if not im: continue
        a=np.asarray(square(im).resize((1160,1160),Image.LANCZOS)); a=seamless(seamless(a,0),1); a=np.asarray(Image.fromarray(a.astype('uint8')).resize((1024,1024),Image.LANCZOS)).astype('f4'); a=flat(a)
        want={'grass':105,'forest':95,'dirt':128,'rock':125,'cobble':125,'stone':178,'dark':86,'wood':112,'logs':105,'tileR':105,'plaster':205,'thatch':135,'bark':98}[n]; a=a*want/a.mean(); sat={'grass':.5,'dirt':.3,'rock':.7,'bark':.8,'cobble':.8}.get(n,1); g=a.mean(2,keepdims=True); a=g+(a-g)*sat; save(n,a)
        if st: save(('tileN' if n=='tileR' else n+'N'),normal(a,st),{'linear':True},q=80,size=512)
        if n=='tileR':
            l=a.mean(2,keepdims=True)
            for t,c in(('tileB',(.62,1.0,1.5)),('tileG',(.98,1.1,.62)),('tileD',(.8,.74,.82))): save(t,l*np.array(c))
    for k,n in SP.items():
        im=src(k)
        if not im: continue
        a,al=key(im,{'leafOak':92,'leafBirch':112,'leafPine':74,'blade':112,'fern':92}.get(n,0),{'leafPine':.74,'leafBirch':.93,'leafOak':.86,'fern':.85,'blade':.84}.get(n,1.1),{'blade':.4,'leafPine':.8}.get(n,.55)); a=bleed(a,al); h,w=al.shape; S=max(h,w); bot=n in('blade','fern','flowers','leafPine'); rgba=np.dstack([np.clip(a,0,255),al*255]).astype('uint8')
        if n in('blade','flowers','fern'): im2=Image.fromarray(rgba).resize((S,S) if w>h*.7 else (int(S*.8),S)); P=Image.new('RGBA',(S,S),tuple(int(v) for v in a.mean((0,1)))+(0,)); P.paste(im2,((S-im2.width)//2,0))
        else: P=Image.new('RGBA',(S,S),tuple(int(v) for v in a.mean((0,1)))+(0,)); P.paste(Image.fromarray(rgba),((S-w)//2,S-h if bot else (S-h)//2))
        save(n,np.asarray(P),{'clamp':True},q=86,size=512)
    ui={}
    (OUT/'ui').mkdir(parents=True,exist_ok=True)
    for p in sorted(RAW.iterdir()):
        n=p.stem; im=src(n) if p.suffix[1:] in('png','jpg','jpeg','webp') else None
        if not im: continue
        if n.startswith('art_'): s={'art_menu':1920}.get(n,1280); im.thumbnail((s,s),Image.LANCZOS); im.save(OUT/'ui'/f'{n}.webp',quality=80,method=6); ui[n]=1
        if n.startswith('pt_'): square(im).resize((320,320),Image.LANCZOS).save(OUT/'ui'/f'{n}.webp',quality=82,method=6); ui[n]=1
        if n=='ui_parchment': a=seamless(seamless(np.asarray(square(im).resize((580,580))),0),1); Image.fromarray(a.astype('uint8')).resize((512,512)).save(OUT/'ui/leather.webp',quality=76); ui['leather']=1
        if n=='ui_icons':
            im=square(im); c=im.width//4; ns=['sword','elf','bow','shield','armor','helm','arrow','potion','bandage','hook','peg','eye','gold','silk','bread','chair']; sh=Image.new('RGBA',(384,384))
            for i in range(16):
                x,y=i%4,i//4; a,al=key(im.crop((x*c+4,y*c+4,(x+1)*c-4,(y+1)*c-4))); q=Image.fromarray(np.dstack([np.clip(a,0,255),al*255]).astype('uint8')); q.thumbnail((88,88),Image.LANCZOS); sh.paste(q,(x*96+(96-q.width)//2,y*96+(96-q.height)//2))
            sh.save(OUT/'ui/icons.webp',quality=88,method=6); ui['icons']=ns
    if src('art_menu'): m=src('art_menu'); m.thumbnail((960,960)); m.save(OUT/'ui/art_menu-s.webp',quality=76,method=6)
    (OUT/'manifest.json').write_text(json.dumps({'tex':tex,'ui':ui})); print(len(tex),'текстур,',len(ui),'картинок интерфейса')
main()
