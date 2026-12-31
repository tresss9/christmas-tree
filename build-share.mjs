// Builds the site, then packs it into share/: one self-contained HTML page (+ song.mp3)
// suitable for any static host or a claude.ai artifact.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, cpSync } from 'node:fs';
execSync('npx vite build', { stdio: 'inherit' });
let html = readFileSync('dist/index.html', 'utf8');
const js = readdirSync('dist/assets').find((f) => f.endsWith('.js'));
let code = readFileSync(`dist/assets/${js}`, 'utf8').replace(/<\/script/gi, '<\\/script');
html = html.replace(/<script type="module"[^>]*src="[^"]+"><\/script>/, '');
const head = html.match(/<head>([\s\S]*)<\/head>/)[1]
  .replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
const page = `${head.trim()}\n${body.trim()}\n<script type="module">\n${code}\n</script>\n`;
mkdirSync('share', { recursive: true });
writeFileSync('share/index.html', page);
cpSync('dist', 'share', { recursive: true, filter: (p) => !p.includes('assets') && !p.endsWith('index.html') });
console.log(`share/index.html ${(page.length / 1024).toFixed(0)} KB + song.mp3`);
