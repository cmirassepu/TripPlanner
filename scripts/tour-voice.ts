/**
 * La voz de los recorridos — `node scripts/tour-voice.ts <recorrido> [voz] [parada,parada]`.
 *
 * Lee los guiones del JSON, los dice con `tour-say.py` (Supertonic 3, una voz
 * neuronal libre que corre en local) y `ffmpeg`, deja los mp3 en
 * `web/tour/audio/` y apunta en el JSON duración, tamaño y huella. La voz es un
 * número: 0–4, de mujer; 5–9, de hombre.
 *
 * Pide TOUR_VOICE_MODEL (la carpeta con los .onnx de Supertonic 3) y
 * TOUR_VOICE_PYTHON (un Python con sherpa-onnx, numpy y num2words).
 */
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import type { Lang, Tour, TourAudio } from '../src/tour/model.ts';

const web = fileURLToPath(new URL('../web/tour/', import.meta.url));
const path = `${web}data/${process.argv[2] ?? 'seville-demo'}.json`;
const voice = Number(process.argv[3] ?? 1);
const model = process.env.TOUR_VOICE_MODEL;
if (!model) throw new Error('Falta TOUR_VOICE_MODEL: la carpeta con el modelo Supertonic 3.');
const python = process.env.TOUR_VOICE_PYTHON ?? 'python3';
const say = fileURLToPath(new URL('tour-say.py', import.meta.url));
const tour = JSON.parse(readFileSync(path, 'utf8')) as Tour;
const tmp = mkdtempSync(join(tmpdir(), 'tour-'));
/** Sin lista, todas. */
const only = process.argv[4]?.split(',');
const spoken = tour.stops.filter((s) => s.kind !== 'break' && (!only || only.includes(s.id)));

async function make(lang: Lang): Promise<Record<string, TourAudio>> {
  const jobs = join(tmp, `${lang}.json`);
  const wav = (id: string) => join(tmp, `${lang}-${id}.wav`);
  writeFileSync(jobs, JSON.stringify(spoken.map((s) => ({ text: s.script[lang], lang, voice, wav: wav(s.id) }))));
  await promisify(execFile)(python, [say, model!, jobs], { maxBuffer: 1e8 });
  mkdirSync(`${web}audio/${lang}`, { recursive: true });
  return Object.fromEntries(spoken.map((s) => {
    const file = `${lang}/${s.id}.mp3`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav(s.id), '-af', 'loudnorm=I=-16', '-ar', '44100', '-ac', '1', '-b:a', '64k', `${web}audio/${file}`]);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${web}audio/${file}`], { encoding: 'utf8' });
    const data = readFileSync(`${web}audio/${file}`);
    return [s.id, { file, seconds: Math.round(Number(probe)), bytes: data.length, v: createHash('sha256').update(data).digest('hex').slice(0, 8) }];
  }));
}

const [es, en] = await Promise.all([make('es'), make('en')]);
for (const s of spoken) s.audio = { es: es[s.id], en: en[s.id] };
rmSync(tmp, { recursive: true });
writeFileSync(path, `${JSON.stringify(tour, null, 2)}\n`);
