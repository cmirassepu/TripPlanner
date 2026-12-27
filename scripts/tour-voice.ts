/**
 * Voz provisional para la maqueta — `node scripts/tour-voice.ts [recorrido]`.
 *
 * Lee los guiones del JSON, los pasa por `pico2wave` (Linux) y `ffmpeg`, deja
 * los mp3 en `web/tour/audio/` y apunta en el JSON duración, tamaño y huella.
 * Es una voz de relleno: los recorridos de verdad llevarán otra.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Lang, Tour, TourAudio } from '../src/tour/model.ts';

const web = fileURLToPath(new URL('../web/tour/', import.meta.url));
const path = `${web}data/${process.argv[2] ?? 'seville-demo'}.json`;
const tour = JSON.parse(readFileSync(path, 'utf8')) as Tour;
const tmp = mkdtempSync(join(tmpdir(), 'tour-'));

for (const stop of tour.stops) {
  if (stop.kind === 'break') continue;
  const make = (lang: Lang): TourAudio => {
    const wav = join(tmp, `${lang}.wav`);
    const file = `${lang}/${stop.id}.mp3`;
    mkdirSync(`${web}audio/${lang}`, { recursive: true });
    execFileSync('pico2wave', ['-l', lang === 'es' ? 'es-ES' : 'en-GB', '-w', wav, stop.script[lang]]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16', '-ar', '24000', '-ac', '1', '-b:a', '48k', `${web}audio/${file}`]);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${web}audio/${file}`], { encoding: 'utf8' });
    const data = readFileSync(`${web}audio/${file}`);
    return { file, seconds: Math.round(Number(probe)), bytes: data.length, v: createHash('sha256').update(data).digest('hex').slice(0, 8) };
  };
  stop.audio = { es: make('es'), en: make('en') };
}

rmSync(tmp, { recursive: true });
writeFileSync(path, `${JSON.stringify(tour, null, 2)}\n`);
