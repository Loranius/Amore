// Сервер для живих перевірок «Зони»: або піднявся, або каже чому ні.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export async function serveZone(port, query = 'demo&debug&q=4') {
  // Чужий сервер на цьому порту відповів би замість нашого, і два прогони йшли б упереміш.
  if (await fetch(`http://localhost:${port}/`).then(() => true, () => false)) throw new Error(`порт ${port} зайнятий: зупини попередній прогін`);
  let log = '';
  let exit = null;
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  vite.stdout.on('data', (chunk) => { log += chunk; });
  vite.stderr.on('data', (chunk) => { log += chunk; });
  vite.on('exit', (code, signal) => { exit = `код ${code}, сигнал ${signal}`; });
  process.on('exit', () => vite.kill());
  const url = `http://localhost:${port}/zone.html?${query}`;
  const started = Date.now();
  while (Date.now() - started < 30000) {
    if (exit !== null) throw new Error(`vite на ${port} зупинився (${exit}):\n${log}`);
    try { if ((await fetch(url)).ok) return { url, log: () => `${exit ?? 'працює'}\n${log}` }; } catch { /* ще піднімається */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`vite на ${port} не піднявся за 30 с:\n${log}`);
}
