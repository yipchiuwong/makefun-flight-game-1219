// Takes the game's screenshots (Node 22+, standard library only): starts headless Chrome, opens
// each scene listed in shots.json on a running `node serve.ts`, waits until the game reports the
// scene rendered (window.__shotReady), and saves a 1280x800 JPEG of the page into screenshots/,
// lowering the quality until it fits the 256 KiB cap. The images are the browser's own renders.
//   node serve.ts &   then   node tools/shoot.ts [--base http://localhost:8080] [--chrome <path>]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const opt = (name: string, dflt: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const base = opt('--base', 'http://localhost:8080/');
const chromePath = opt('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const only = opt('--only', '');
const port = 9333;
const MAX_BYTES = 262144;

type Shot = { name: string; query: string };
const shots: Shot[] = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const profile = mkdtempSync(join(tmpdir(), 'saltwind-shoot-'));
const chrome = spawn(chromePath, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1280,800', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForChrome() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return; } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error('Chrome did not start');
}

function connect(wsUrl: string) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map<number, (v: any) => void>();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)!(msg); pending.delete(msg.id); }
  });
  const ready = new Promise<void>((res, rej) => { ws.addEventListener('open', () => res()); ws.addEventListener('error', rej); });
  const send = (method: string, params: object = {}) => new Promise<any>((res) => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
  return { ready, send, close: () => ws.close() };
}

async function shoot(shot: Shot) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = connect(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.enable');
  await cdp.send('Page.navigate', { url: new URL(shot.query, base).href });
  let ok = false;
  for (let i = 0; i < 600 && !ok; i++) {
    await sleep(100);
    const r = await cdp.send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    ok = r.result?.result?.value === true;
  }
  if (!ok) throw new Error(`${shot.name}: the scene never reported ready`);
  await sleep(300);
  for (let q = 88; q >= 50; q -= 4) {
    const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: q, captureBeyondViewport: false });
    const bytes = Buffer.from(r.result.data, 'base64');
    if (bytes.length <= MAX_BYTES || q <= 50) {
      writeFileSync(join(root, 'screenshots', shot.name), bytes);
      console.log(`${shot.name}: quality ${q}, ${bytes.length} bytes`);
      break;
    }
  }
  cdp.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
}

try {
  await waitForChrome();
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  for (const s of shots) if (!only || s.name.includes(only)) await shoot(s);
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
