// Gate validator for the token-radar-01 entry: mirrors the seven gate rows in RULES.txt
// (dashboard_files, board_file, sorted_by_value, coverage, farm_steps, screenshots,
// dossier_matches) against a generated /output directory. Run from the entry root:
//   node validate.mjs [out-dir] [snapshot.json]
// Exits 0 when every row passes, 1 otherwise. Not part of the submission: it is a local check.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const out = process.argv[2] ?? 'out';
const snapshotPath = process.argv[3] ?? '../token-radar-01-kit/input/snapshot.json';
const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
const snapSlugs = new Set(snapshot.protocols.map((p) => p.slug));
const watchlist = snapshot.watchlist;

let failures = 0;
function row(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(16)} ${detail}`);
  if (!ok) failures++;
}

// 1. dashboard_files: index.html + >=1 .css + >=1 .js, <=400 files, <=4 MiB, no http/https anywhere.
{
  const dir = join(out, 'dashboard');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()) : [];
  const totalBytes = files.reduce((s, f) => s + statSync(join(dir, f)).size, 0);
  const hasHtml = files.includes('index.html');
  const hasCss = files.some((f) => f.endsWith('.css'));
  const hasJs = files.some((f) => f.endsWith('.js'));
  const bad = [];
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    if (/https?:\/\//i.test(text)) bad.push(f);
  }
  const ok = hasHtml && hasCss && hasJs && files.length <= 400 && totalBytes <= 4 * 1024 * 1024 && bad.length === 0;
  row('dashboard_files', ok, `${files.length} files, ${(totalBytes / 1024).toFixed(1)} KiB, html=${hasHtml} css=${hasCss} js=${hasJs}, http/https in: ${bad.join(', ') || 'none'}`);
}

// 2. board_file: 100-4000 rows, <=8 MiB, slug in snapshot, rank, positive whole implied <=1e14,
//    farm_steps 3-12 strings 20-600 chars, not all values equal.
let board;
{
  const path = join(out, 'board.json');
  const size = existsSync(path) ? statSync(path).size : 0;
  board = JSON.parse(readFileSync(path, 'utf8')).rows;
  const n = board.length;
  const badSlug = board.find((r) => !snapSlugs.has(r.slug));
  const badImplied = board.find((r) => !Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14);
  const badSteps = board.find((r) => !Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12 || r.farm_steps.some((s) => typeof s !== 'string' || s.length < 20 || s.length > 600));
  const allEqual = n >= 2 && board.every((r) => r.implied_value_usd === board[0].implied_value_usd);
  const ok = n >= 100 && n <= 4000 && size <= 8 * 1024 * 1024 && !badSlug && !badImplied && !badSteps && !allEqual;
  row('board_file', ok, `${n} rows, ${(size / 1024 / 1024).toFixed(2)} MiB, bad slug=${badSlug?.slug ?? 'none'}, bad implied=${badImplied?.slug ?? 'none'}, bad steps=${badSteps?.slug ?? 'none'}, all equal=${allEqual}`);
}

// 3. sorted_by_value: ranks exactly 1..N, implied non-rising with rank.
{
  let ok = true;
  let why = '';
  for (let i = 0; i < board.length; i++) {
    if (board[i].rank !== i + 1) { ok = false; why = `rank ${i + 1} is ${board[i].rank}`; break; }
    if (i > 0 && board[i].implied_value_usd > board[i - 1].implied_value_usd) { ok = false; why = `row ${i + 1} outranks row ${i}`; break; }
  }
  row('sorted_by_value', ok, why || `${board.length} rows, ranks 1..${board.length}, implied ${board[0].implied_value_usd} down to ${board[board.length - 1].implied_value_usd}`);
}

// 4. coverage: every watchlist slug present.
{
  const have = new Set(board.map((r) => r.slug));
  const missing = watchlist.filter((s) => !have.has(s));
  row('coverage', missing.length === 0, `${watchlist.length - missing.length}/${watchlist.length} watchlist slugs present${missing.length ? ', missing: ' + missing.slice(0, 5).join(', ') : ''}`);
}

// 5. farm_steps: 3-12 strings, 20-600 chars (checked per row above, repeated here as its own row).
{
  const bad = board.find((r) => !Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12 || r.farm_steps.some((s) => typeof s !== 'string' || s.length < 20 || s.length > 600));
  const counts = new Map();
  for (const r of board) counts.set(r.farm_steps.length, (counts.get(r.farm_steps.length) ?? 0) + 1);
  row('farm_steps', !bad, bad ? `bad row: ${bad.slug}` : `${board.length} rows, step counts: ${[...counts.entries()].map(([k, v]) => `${k}x${v}`).join(', ')}`);
}

// 6. screenshots: 3-4 images, PNG/JPEG, <=512 KiB each, long side <=1440, short side >=800.
{
  const dir = join(out, 'screenshots');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()) : [];
  const problems = [];
  for (const f of files) {
    const buf = readFileSync(join(dir, f));
    const size = buf.length;
    if (size > 512 * 1024) problems.push(`${f} is ${(size / 1024).toFixed(0)} KiB`);
    const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (!isPng && !isJpeg) { problems.push(`${f} is not PNG or JPEG`); continue; }
    if (isPng) {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      const long = Math.max(w, h);
      const short = Math.min(w, h);
      if (long > 1440 || short < 800) problems.push(`${f} is ${w}x${h}`);
    }
    if (isJpeg) {
      // JPEG dimensions: scan for the SOF0/SOF2 marker.
      let off = 2;
      let dims = null;
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) break;
        const marker = buf[off + 1];
        const len = buf.readUInt16BE(off + 2);
        if (marker >= 0xc0 && marker <= 0xc3 && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          dims = { h: buf.readUInt16BE(off + 5), w: buf.readUInt16BE(off + 7) };
          break;
        }
        off += 2 + len;
      }
      if (dims) {
        const long = Math.max(dims.w, dims.h);
        const short = Math.min(dims.w, dims.h);
        if (long > 1440 || short < 800) problems.push(`${f} is ${dims.w}x${dims.h}`);
      } else problems.push(`${f}: JPEG dimensions not found`);
    }
  }
  const ok = files.length >= 3 && files.length <= 4 && problems.length === 0;
  row('screenshots', ok, `${files.length} images (${files.join(', ')}), ${problems.join('; ') || 'all within size and dimension caps'}`);
}

// 7. dossier_matches: dossier.json is byte-for-byte what a fresh main.ts run writes, <=1.5 MiB.
{
  const path = join(out, 'dossier.json');
  const size = existsSync(path) ? statSync(path).size : 0;
  const fresh = join(out, 'dossier.fresh.json');
  const okSize = size <= 1_572_864;
  let okBytes = false;
  if (existsSync(fresh)) {
    okBytes = readFileSync(path).equals(readFileSync(fresh));
  }
  row('dossier_matches', okSize && okBytes, `${(size / 1024).toFixed(1)} KiB, ${okBytes ? 'byte-identical to a fresh run' : 'no fresh dossier to compare (run: MAKEFUN_OUTPUT_DIR=out2 node main.ts --input <snapshot> && cp out2/dossier.json out/dossier.fresh.json, then re-run this validator)'}`);
}

console.log(failures === 0 ? 'ALL GATE ROWS PASS' : `${failures} GATE ROW(S) FAIL`);
process.exit(failures === 0 ? 0 : 1);
