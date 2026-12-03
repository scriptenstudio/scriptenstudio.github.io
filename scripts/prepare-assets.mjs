import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Override paths via env variables when regenerating media from raw master drives
const BRAND_VAULT = process.env.SCRIPTEN_ROOT_DIR || '';
const RAW_DIR = process.env.SCRIPTEN_RAW_DIR || (BRAND_VAULT ? path.join(BRAND_VAULT, 'VELLEX 26', 'PORTFOLIO', 'RAW') : '');

if (!RAW_DIR || !fs.existsSync(RAW_DIR)) {
  console.log('Set SCRIPTEN_ROOT_DIR or SCRIPTEN_RAW_DIR to regenerate trimmed portfolio highlights.');
  process.exit(0);
}

const VIDEO_OUT = path.resolve('public', 'video');
const POSTER_OUT = path.resolve('public', 'posters');
fs.mkdirSync(VIDEO_OUT, { recursive: true });
fs.mkdirSync(POSTER_OUT, { recursive: true });

const REELS = [
  { id: 'uf-aftermovie-opener', rel: path.join('STAGE_SET_2', 'AFTERMOVIE.mp4'), ss: '0', dur: '32', posterAt: '23' },
  { id: 'uf-illi-walkout', rel: path.join('WALKOUTS', 'ILLI.mp4'), ss: '14', dur: '28', posterAt: '20' },
  { id: 'uf-kevin-walkout', rel: path.join('WALKOUTS', 'KEVIN.mp4'), ss: '18', dur: '34', posterAt: '25' },
  { id: 'uf-mensa-walkout', rel: path.join('WALKOUTS', 'MENSA.mp4'), ss: '16', dur: '33', posterAt: '24' },
  { id: 'uf-mula-walkout', rel: path.join('WALKOUTS', 'MULA.mp4'), ss: '16', dur: '36', posterAt: '26' },
  { id: 'uf-mainstage-intro', rel: path.join('STAGE_SET_1', '1.mov'), ss: '8', dur: '36', posterAt: '16' },
  { id: 'brand-character-ad', rel: 'brand_character_anim.mp4', ss: '0', dur: '22.6', posterAt: '10' },
  { id: 'work-art-monologue', rel: 'Var 1.mp4', ss: '4.5', dur: '36', posterAt: '12' },
  { id: 'indie-roadtrip-story', rel: 'vellex_road_trip (1080p).mp4', ss: '28', dur: '36', posterAt: '15' },
  { id: 'radamanth-anime-film', rel: 'radamanth_short_1080p.mp4', ss: '10', dur: '32', posterAt: '14' },
];

for (const r of REELS) {
  const src = path.join(RAW_DIR, r.rel);
  if (!fs.existsSync(src)) continue;
  const outMp4 = path.join(VIDEO_OUT, `${r.id}.mp4`);
  const outPoster = path.join(POSTER_OUT, `${r.id}.webp`);
  const fadeOutSt = (Number(r.dur) - 1.2).toFixed(2);
  const af = `afade=t=in:st=0:d=0.08,afade=t=out:st=${fadeOutSt}:d=1.2`;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', r.ss, '-t', r.dur, '-i', src, '-map', '0:v:0', '-map', '0:a:0', '-map_metadata', '-1', '-fflags', '+bitexact', '-vf', 'scale=min(1280\\,iw):-2', '-af', af, '-c:v', 'libx264', '-crf', '24', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', outMp4]);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', r.posterAt, '-i', outMp4, '-frames:v', '1', '-vf', 'scale=800:450:force_original_aspect_ratio=increase,crop=800:450', outPoster]);
}
