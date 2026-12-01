"""Record the complete cast with explicit Russian stress and update the local browser manifest."""
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import torch

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
GAME = HERE.parents[2]
spec = importlib.util.spec_from_file_location('marked_speech', GAME / 'assets/oath/render.py')
speech = importlib.util.module_from_spec(spec)
spec.loader.exec_module(speech)
engine = speech.engine
CAST = {
    'Лесной разведчик': ('ru_bogdan', 1.025, .21),
    'Дворцовый стражник': ('ru_roman', 1.035, .19),
    'Владыка форта': ('ru_sibday', .975, .24),
    'Дарёна, травница': ('ru_zinaida', 1.031, .22),
    'Аглая, красильщица': ('ru_karina', 1.035, .20),
    'Тимофей, сенокосец': ('ru_marat', .982, .23),
}

def build(model_path):
    if hashlib.sha256(model_path.read_bytes()).hexdigest() != engine.MODEL_SHA256:
        raise ValueError('Unexpected Silero model')
    rows = [row.split('|') for row in (HERE / 'lines.txt').read_text().splitlines() if row.strip()]
    for _, speaker, marked in rows:
        assert speaker in CAST
        speech.lexicon(marked)
    torch.set_num_threads(3)
    model = torch.package.PackageImporter(str(model_path)).load_pickle('tts_models', 'model')
    model.to(torch.device('cpu'))
    bank = {}
    with tempfile.TemporaryDirectory() as tmp:
        for key, speaker, marked in rows:
            line = marked.replace('+', '')
            engine.CAST[key.split('-')[0]] = CAST[speaker]
            audio, pace = engine.synthesize(model, line, key, speech.lexicon(marked))
            out = HERE / (key + '.mp3')
            engine.encode(audio, pace, Path(tmp) / 'ferry.wav', out)
            seconds = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries',
                'format=duration', '-of', 'csv=p=0', str(out)], text=True))
            bank[key] = [speaker, line, round(seconds, 3)]
            print(key, round(seconds, 3), flush=True)
    # Embedded in the runtime module so file:// requires no manifest fetch.
    runtime = GAME / 'flood-sound.js'
    source = runtime.read_text()
    head, tail = source.split('/* BEGIN RECORDINGS */', 1)
    _, tail = tail.split('/* END RECORDINGS */', 1)
    runtime.write_text(head + '/* BEGIN RECORDINGS */\n  const recordings = '
        + json.dumps(bank, ensure_ascii=False, indent=2) + ';\n  /* END RECORDINGS */' + tail)

if __name__ == '__main__':
    build(Path(sys.argv[1]))
