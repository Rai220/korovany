"""Render the salt-yard cast. Usage: python render.py /path/to/v5_cis_base_nostress.pt"""
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import torch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('marked_voice', HERE.parent / 'oath/render.py')
voice = importlib.util.module_from_spec(spec)
spec.loader.exec_module(voice)
engine = voice.engine
engine.CAST.update({
    'weigher': ('ru_oksana', 1.03, .23),
    'runner': ('ru_bogdan', 1.08, .14),
    'bailiff': ('ru_alexandr', .97, .21),
    'watch': ('ru_marat', 1.04, .16),
})

def lines():
    for row in (HERE / 'lines.txt').read_text().splitlines():
        if row.strip():
            yield row.split('|')

def build(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != engine.MODEL_SHA256:
        raise ValueError('Unexpected Silero weights')
    rows = list(lines())
    for _, _, marked in rows:
        voice.lexicon(marked)
    torch.set_num_threads(3)
    model = torch.package.PackageImporter(str(path)).load_pickle('tts_models', 'model')
    model.to(torch.device('cpu'))
    bank = {}
    with tempfile.TemporaryDirectory() as tmp:
        for key, speaker, marked in rows:
            line = marked.replace('+','')
            mp3 = HERE / (key + '.mp3')
            audio, pace = engine.synthesize(model, line, key, voice.lexicon(marked))
            engine.encode(audio, pace, Path(tmp) / 'take.wav', mp3)
            seconds = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(mp3)],text=True))
            bank[key] = [speaker, line, './assets/relay/' + mp3.name, round(seconds,3)]
            print(key, round(seconds,3), flush=True)
    (HERE / 'voice-clips.js').write_text("'use strict';\nconst relaySpeech = " + json.dumps(bank, ensure_ascii=False, indent=2) + ';\nrealmVoice.register(Object.values(relaySpeech));\n')

if __name__ == '__main__':
    build(Path(sys.argv[1]))
