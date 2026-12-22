// Render the portfolio page's sections to PNG frames in ONE headless-Chromium session,
// stepping virtual time so animations advance smoothly and deterministically.
// usage: node capture.mjs <theme light|dark> <outdir> [section,section,...]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [theme = 'light', OUT = './out', only = ''] = process.argv.slice(2);
const wanted = (name) => !only || only.split(',').includes(name);
const CH = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const URL = 'http://127.0.0.1:8765/';
const W = 1000, DSF = 2, PORT = 9300 + (theme === 'dark' ? 1 : 0);
mkdirSync(OUT, { recursive: true });

const proc = spawn(CH, [`--remote-debugging-port=${PORT}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 50 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(100); } }

const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); const waiters = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  else if (m.method) for (const w of [...waiters]) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); }
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const once = (method) => new Promise((res) => waiters.push({ method, res }));

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
const s = (m, p) => send(m, p, S);
await s('Page.enable'); await s('Runtime.enable');
await s('Emulation.setDeviceMetricsOverride', { width: W, height: 7000, deviceScaleFactor: DSF, mobile: false });
await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
await s('Page.addScriptToEvaluateOnNewDocument', { source: `
  document.documentElement.dataset.theme = ${JSON.stringify(theme)};
  window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
  window.cancelAnimationFrame = clearTimeout;
  let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
` });
await s('Page.navigate', { url: URL });
await once('Page.loadEventFired');
await s('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });
await s('Runtime.evaluate', { expression: `(() => { const st = document.createElement('style');
  st.textContent = '.nav,.hint,.skip{display:none!important} .reveal{opacity:1!important;transform:none!important} *{transition:none!important} .feature-lg{grid-template-columns:.82fr 1.18fr!important} .feature-flip{grid-template-columns:1.18fr .82fr!important}' +
    ' .hero{min-height:0!important} .hero-inner{padding:72px 16px 52px!important} .section{padding-top:64px!important;padding-bottom:8px!important}' +
    ' .sec-head{margin-bottom:28px!important} .stack div{padding:18px 20px 6px 0!important} .contact{padding-top:56px!important;padding-bottom:56px!important}' +
    ' .contact h2{margin-bottom:24px!important} .lab-layout{grid-template-columns:250px 1fr!important} .lab-stage{min-height:540px!important}';
  document.head.append(st); })()` });
await sleep(800);

// Resize viewport to the full page so every section counts as on-screen (demos pause when hidden).
const H = (await s('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true })).result.value;
await s('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DSF, mobile: false });
if (wanted('lab')) {
// Load Emergence (v3) in the lab and fast-forward it ~9 simulated minutes so multicellular life has evolved.
await s('Runtime.evaluate', { expression: "document.querySelector('#labList button[data-v=\"v3\"]').click(); document.querySelector('#stageLoad').click()" });
await sleep(3000);
const inFrame = (js) => s('Runtime.evaluate', { returnByValue: true, expression: `document.querySelector('#stageFrame iframe').contentDocument.${js}` });
// Drive the sim's frame loop with timers so virtual time moves it; a screenshot flushes the pending native frame.
await s('Runtime.evaluate', { expression: `(() => { const w = document.querySelector('#stageFrame iframe').contentWindow;
  w.requestAnimationFrame = (cb) => w.setTimeout(() => cb(w.performance.now()), 16); })()` });
await s('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 10, height: 10, scale: 1 } });
await inFrame(`querySelector('[data-speed="5"]').click()`);              // 16x
{ const done = once('Emulation.virtualTimeBudgetExpired');
  await s('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 34000 });
  await done; }
await inFrame(`querySelector('[data-speed="3"]').click()`);              // 4x while recording
console.log(theme, 'v3', (await inFrame(`getElementById('clock').textContent`)).result.value);
await sleep(1500);
}

const seg = (await s('Runtime.evaluate', { returnByValue: true, expression: `(() => {
  const r = (q) => document.querySelector(q).getBoundingClientRect();
  const y = (v) => Math.round(v + scrollY);
  const at = (q) => { const b = r(q + ' .clip-demo img'); return { x: Math.round(b.left), y: y(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
  const arc = r('.feature-lg:not(.feature-flip)'), vs = r('.feature-flip'), dw = r('#driftwold'), sy = r('#symbiogenesis'), grid = r('.feature-grid'),
        work = r('#work'), lab = r('#lab'), foot = r('.foot'), hero = r('.hero');
  return [
    { name: 'hero',  y0: y(hero.top),       y1: y(work.top),        frames: 48, step: 140 },
    { name: 'work',  y0: y(work.top),       y1: y(arc.top) - 10 },
    { name: 'arc',   y0: y(arc.top) - 10,   y1: y(arc.bottom) + 10, frames: 165, step: 100 },
    { name: 'voicescript', y0: y(vs.top) - 10, y1: y(vs.bottom) + 10, frames: 210, step: 100 },
    // Recorded clips: only the still section is captured; tools/clips.sh lays the clip over its rect (page pixels).
    { name: 'symbiogenesis', y0: y(sy.top) - 10, y1: y(sy.bottom) + 10, clip: at('#symbiogenesis') },
    { name: 'driftwold', y0: y(dw.top) - 10, y1: y(dw.bottom) + 10, clip: at('#driftwold') },
    { name: 'orqara', y0: y(dw.bottom) + 10, y1: y(grid.bottom) },
    { name: 'lab',   y0: y(grid.bottom),    y1: y(lab.bottom),   frames: 60, step: 100 },
    { name: 'more',  y0: y(lab.bottom),     y1: y(foot.bottom) },
  ];
})()` })).result.value.filter((x) => wanted(x.name));
writeFileSync(`${OUT}/segments.json`, JSON.stringify(seg, null, 2));

const shot = async (sg, file) => {
  const { data } = await s('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: sg.y0, width: W, height: sg.y1 - sg.y0, scale: sg.clip ? 1 / DSF : 1 } });
  writeFileSync(file, Buffer.from(data, 'base64'));
};
for (const sg of seg.filter((x) => !x.frames)) await shot(sg, `${OUT}/${sg.name}.png`);

// Animated segments: pause virtual time, then advance it one frame-step at a time.
await s('Emulation.setVirtualTimePolicy', { policy: 'pause' });
for (const sg of seg.filter((x) => x.frames)) {
  mkdirSync(`${OUT}/${sg.name}`, { recursive: true });
  for (let i = 0; i < sg.frames; i++) {
    const done = once('Emulation.virtualTimeBudgetExpired');
    await s('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: sg.step });
    await done;
    await shot(sg, `${OUT}/${sg.name}/f${String(i).padStart(4, '0')}.png`);
  }
}
ws.close(); proc.kill();
console.log(theme, 'done', seg.map((x) => `${x.name}:${x.y1 - x.y0}`).join(' '));
