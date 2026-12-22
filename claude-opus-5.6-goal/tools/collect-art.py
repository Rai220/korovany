"""Забирает картинки, которые agy нарисовал, но не скопировал: ищет в его папке диалоги с путём нашего art-raw."""
import re, shutil
from pathlib import Path
R=Path(__file__).parent.resolve(); RAW=R/'art-raw'; A=Path.home()/'.gemini/antigravity-cli'; names=[l.split('\t')[0] for l in (R/'art-prompts.tsv').read_text().splitlines()]
pat=re.compile(re.escape(str(RAW)+'/').encode()+rb'([a-z_]+)\.png'); best={}
for db in (A/'conversations').glob('*.db'):
    d=A/'brain'/db.stem; im=[p for p in d.glob('*') if p.suffix.lower() in('.png','.jpg','.jpeg','.webp')] if d.is_dir() else []
    if not im: continue
    b=b''.join(p.read_bytes() for p in (db,Path(str(db)+'-wal')) if p.exists()); m=pat.search(b)
    if m and m[1].decode() in names:
        p=max(im,key=lambda q:q.stat().st_mtime); n=m[1].decode()
        if n not in best or p.stat().st_mtime>best[n].stat().st_mtime: best[n]=p
for n,p in best.items():
    if not any((RAW/f'{n}{e}').exists() for e in('.png','.jpg','.jpeg','.webp')): shutil.copy2(p,RAW/f'{n}{p.suffix.lower()}')
have={p.stem for p in RAW.iterdir()}; print('есть',len(have),'из',len(names),'| нет:',' '.join(n for n in names if n not in have))
