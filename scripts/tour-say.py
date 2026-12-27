"""La voz de los recorridos: `tour-say.py <modelo> <trabajos.json>`.

La llama `tour-voice.ts`. Usa Supertonic 3 (voz neuronal, 31 idiomas, en local)
con sherpa-onnx. Cada trabajo es {text, lang, voice, wav}. Se dice párrafo a
párrafo, con una pausa entre uno y otro, y los años se escriben con letras.
"""
import json
import re
import sys
import wave

import numpy as np
import sherpa_onnx as so
from num2words import num2words

PAUSE = 0.65  # segundos entre párrafos
model, jobs = sys.argv[1], json.load(open(sys.argv[2]))
f = lambda n: f'{model}/{n}'
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
    supertonic=so.OfflineTtsSupertonicModelConfig(
        duration_predictor=f('duration_predictor.onnx'), text_encoder=f('text_encoder.onnx'),
        vector_estimator=f('vector_estimator.onnx'), vocoder=f('vocoder.onnx'), tts_json=f('tts.json'),
        unicode_indexer=f('unicode_indexer.bin'), voice_style=f('voice.bin')), num_threads=2)))


def spoken(text: str, lang: str) -> str:
    text = text.replace('’', "'").replace('…', '...')
    year = lambda m: num2words(int(m[0]), lang=lang, to='year' if lang == 'en' else 'cardinal')
    text = re.sub(r'\b1\d{3}\b', year, text)
    return re.sub(r'\b\d+\b', lambda m: num2words(int(m[0]), lang=lang), text)


def trim(x):
    loud = np.flatnonzero(np.abs(x) > 0.01)
    pad = int(tts.sample_rate * 0.06)
    return x[max(0, loud[0] - pad):loud[-1] + pad] if len(loud) else x


for job in jobs:
    parts = []
    for paragraph in job['text'].split('\n\n'):
        g = so.GenerationConfig()
        g.sid, g.speed, g.num_steps, g.extra = job['voice'], 1.0, 16, {'lang': job['lang']}
        parts += [trim(np.array(tts.generate(spoken(paragraph, job['lang']), g).samples)), np.zeros(int(tts.sample_rate * PAUSE))]
    x = np.clip(np.concatenate(parts), -1, 1)
    with wave.open(job['wav'], 'wb') as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(tts.sample_rate)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print(job['wav'], round(len(x) / tts.sample_rate), 's', flush=True)
