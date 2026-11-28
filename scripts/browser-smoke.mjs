import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Uses an isolated browser profile: these tests never access the user's organizer data.
const artifacts = path.resolve('.test-artifacts');
await mkdir(artifacts, { recursive: true });
const edgePath = process.env.EDGE_BIN ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = 'http://127.0.0.1:4175/Hot-Girl-Organizer/';
const children = [];
let socket;
const pending = new Map();
let sequence = 0;
const errors = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(action, description) {
  for (let i = 0; i < 100; i++) {
    try { if (await action()) return; } catch { /* Wait for process startup or React commit. */ }
    await delay(100);
  }
  throw new Error(`Timed out: ${description}`);
}
function command(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 10000);
    pending.set(id, { resolve: result => { clearTimeout(timeout); resolve(result); }, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'Browser evaluation failed');
  return result.result.value;
}
const click = selector => evaluate(`(() => {
  const element = document.querySelector(${JSON.stringify(selector)});
  element.focus();
  element.click();
})()`);
const input = (selector, value) => evaluate(`(() => {
  const element = document.querySelector(${JSON.stringify(selector)});
  const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)});
  element.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
const exists = selector => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
const stored = key => evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);
async function screenshot(name) {
  const { cssContentSize } = await command('Page.getLayoutMetrics');
  const result = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 1 } });
  await writeFile(path.join(artifacts, name), Buffer.from(result.data, 'base64'));
}
try {
  const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4175', '--strictPort'], { windowsHide: true, stdio: 'ignore' });
  children.push(preview);
  await until(async () => (await fetch(base)).ok, 'production preview');
  const edge = spawn(edgePath, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=9331', `--user-data-dir=${path.join(artifacts, `profile-${Date.now()}`)}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  children.push(edge);
  let tab;
  await until(async () => {
    tab = (await (await fetch('http://127.0.0.1:9331/json/list')).json()).find(item => item.type === 'page');
    return !!tab;
  }, 'isolated Edge');
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const handler = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) handler?.reject(new Error(message.error.message));
      else handler?.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
  });
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: base });
  await until(() => exists('.routine-row'), 'dashboard');
  assert.equal(await evaluate('localStorage.length'), 0, 'Opening the app must not write defaults or migrations');
  await screenshot('desktop.png');

  await click('.mood-good');
  await evaluate(`document.querySelector('[role="slider"]').focus()`);
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 });
  await until(() => evaluate(`document.querySelector('[role="slider"]').getAttribute('aria-valuenow') === '100'`), 'keyboard energy adjustment');
  await until(async () => Object.values(await stored('hot-girl-moodboard') ?? {}).some(entry => entry.mood === 'good'), 'mood save');

  await click('.routine-row button');
  await until(async () => (await stored('hot-girl-habits') ?? []).some(routine => routine.completed.length), 'routine completion');
  await click('.routines-add');
  await until(() => exists('[role="dialog"]'), 'routine editor');
  assert.equal(await evaluate('document.querySelector("#root").inert'), true);
  await evaluate(`document.querySelector('[role="dialog"]').focus()`);
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', modifiers: 8, windowsVirtualKeyCode: 9 });
  assert.equal(await evaluate(`document.activeElement.classList.contains('routine-modal-save')`), true, 'Shift+Tab wraps to last dialog control');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')?.startsWith('Icon for ')`), true, 'Tab wraps to first dialog control');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(async () => !(await exists('[role="dialog"]')), 'Escape dismisses editor');
  assert.equal(await evaluate('document.activeElement.classList.contains("routines-add")'), true, 'Focus returns to routine editor trigger');

  await click('.activities-add');
  await until(() => exists('.hgo-select-activity'), 'activity picker');
  await click('.hgo-select-activity');
  await until(() => exists('.hgo-primary'), 'activity editor');
  await input('input[type="number"]', '20');
  await click('.hgo-primary');
  await until(async () => (await stored('hot-girl-moments') ?? []).length === 1, 'activity save');
  await click('.activities [aria-label^="Edit "]');
  await until(() => exists('.hgo-primary'), 'saved activity editor');
  await input('input[type="number"]', '25');
  await click('.hgo-primary');
  await until(async () => (await stored('hot-girl-moments'))[0].minutes === 25, 'activity edit');

  await input('[aria-label="New reminder"]', 'Browser smoke reminder');
  await click('.new-reminder button[type="submit"]');
  await until(() => exists('[aria-label="Mark Browser smoke reminder as handled"]'), 'reminder creation');
  await click('[aria-label="Mark Browser smoke reminder as handled"]');
  await until(async () => (await stored('hot-girl-moments') ?? []).some(moment => moment.source === 'reminder'), 'reminder archived in history');
  assert.equal((await stored('hot-girl-reminders'))[0].done, true);

  await click('[aria-label="Previous day"]');
  await until(() => evaluate('document.querySelectorAll(".activities-entry").length === 0'), 'date navigation');
  await click('[aria-label="Next day"]');
  await until(() => evaluate('document.querySelectorAll(".activities-entry").length === 2'), 'return to logged day');
  await input('[aria-label="Search activity history"]', 'Avery');
  await until(() => exists('.last-done-result'), 'history search');
  await click('.last-done-result');
  await until(() => exists('.last-done-history-row'), 'history details');
  await click('.last-done-history-row');
  await command('Page.reload');
  await until(() => exists('.mood-good.selected'), 'persisted mood after reload');
  assert.equal((await stored('hot-girl-moments')).length, 2, 'Reload preserves logs');

  await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await screenshot('mobile.png');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'Phone has no horizontal document overflow');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".moodboard")).display !== "none"'), true);

  // A corrupt category must remain byte-for-byte intact after a user attempts a change.
  await evaluate(`localStorage.setItem('hot-girl-reminders', '[broken'); dispatchEvent(new Event('hgo-data-restored'))`);
  await until(() => exists('[role="alert"]'), 'corruption warning');
  await input('[aria-label="New reminder"]', 'must not overwrite');
  await click('.new-reminder button[type="submit"]');
  assert.equal(await evaluate(`localStorage.getItem('hot-girl-reminders')`), '[broken');
  assert.equal(errors.length, 0, `No uncaught browser errors: ${JSON.stringify(errors)}`);
  console.log('Browser smoke passed: pristine startup, mood/energy, routines, focus/Escape, activity create/edit, reminder archival, date navigation, reload, mobile layout, corrupt-data protection.');
  console.log(`Screenshots: ${artifacts}`);
} finally {
  socket?.close();
  for (const child of children.reverse()) child.kill();
}
