// Gravitas — Skybound Tactics (make.fun entry, Node 22, standard library only).
//
// The game itself is the game/ folder beside this file: plain static files a desktop
// browser loads offline (game/index.html + game/src/main.js + game/src/style.css, no
// libraries, no network requests, works from file://). This program hands it in: it
// copies game/ and screenshots/ to /output and writes /output/dossier.json, the summary
// the judge reads, using the vendored make.fun library in vendor/makefun-game.ts.
//
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: open game/index.html in a browser, or serve the folder statically.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: dossier text budget, at most 4 screenshots of at most 256 KiB,
// and bounds on the game/ tree so an entry the scorer would refuse is refused here.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
console.log('dossier written to', join(out, 'dossier.json'));
