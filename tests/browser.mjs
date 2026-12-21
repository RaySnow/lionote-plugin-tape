import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const browserPath = process.env.CHROMIUM_EXE || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium',
].find(existsSync);
assert.ok(browserPath, '请用 CHROMIUM_EXE 指定 Chrome、Edge 或 Chromium。');

const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
assert.deepEqual(manifest, {
  id: 'studio.answer-tape',
  name: '胶带',
  description: '在白板工具中用胶带框住 PDF 上的答案。做完点一条揭晓，再点盖回。胶带留在当前白板。',
  version: '1.0.0',
  minSdkVersion: '1.2.0',
  platforms: ['windows'],
  permissions: ['whiteboard.activate'],
  network: {enabled: false},
  views: [{id: 'main', entry: 'index.html'}],
  contributions: [{id: 'tape', slot: 'whiteboard.tool', title: '胶带', view: 'main'}],
});

async function eventually(check, description) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await check();
    if (result) return result;
    await wait(50);
  }
  throw new Error('等待超时：' + description);
}

const profile = await mkdtemp(join(tmpdir(), 'lionote-tape-test-'));
const browser = spawn(browserPath, [
  '--headless', '--disable-gpu', '--disable-extensions',
  '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--user-data-dir=' + profile, 'about:blank',
], {stdio: 'ignore', windowsHide: true});
let launchError;
const stopped = new Promise(resolve => browser.once('close', resolve));
browser.on('error', error => { launchError = error; });

let socket;
try {
  const port = await eventually(async () => {
    if (launchError) throw launchError;
    if (browser.exitCode !== null) throw new Error('Chromium 已退出：' + browser.exitCode);
    try {
      return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }, 'Chromium 启动');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, {once: true});
    socket.addEventListener('error', reject, {once: true});
  });

  let nextId = 0;
  const responseHandlers = new Map();
  socket.addEventListener('message', event => {
    const reply = JSON.parse(event.data);
    responseHandlers.get(reply.id)?.(reply);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      responseHandlers.delete(id);
      reject(new Error('Chromium 操作超时：' + method));
    }, 5000);
    responseHandlers.set(id, reply => {
      clearTimeout(timer);
      responseHandlers.delete(id);
      if (reply.error) reject(new Error(reply.error.message));
      else resolve(reply.result);
    });
    socket.send(JSON.stringify({id, method, params}));
  });
  const run = async expression => {
    const response = await call('Runtime.evaluate', {expression, returnByValue: true});
    if (response.exceptionDetails) throw new Error(response.result.description);
    return response.result.value;
  };
  const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const click = selector => run(element(selector) + '.click()');
  const mode = value => '.host-action[data-mode="' + value + '"]';
  const tape = id => '[data-tape-id="' + id + '"]';
  const visibleStates = () => run('Array.from(document.querySelectorAll(".tape"), tape => tape.hasAttribute("data-revealed"))');
  const viewport = (width, height) => call('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
  const point = (type, x, y) => call('Input.dispatchMouseEvent', {
    type, x, y,
    button: type === 'mouseMoved' ? 'none' : 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
  });
  const capture = async name => {
    if (!process.env.TAPE_TEST_SCREENSHOTS) return;
    const {data} = await call('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
    await writeFile(join(process.env.TAPE_TEST_SCREENSHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };

  await viewport(1000, 730);
  const bridge = `<script>
    window.calls = [];
    window.lionote = {
      ready: new Promise(resolve => window.connect = resolve),
      call(method, payload) {
        window.calls.push({method, payload});
        return new Promise((resolve, reject) => { window.accept = resolve; window.fail = reject; });
      },
    };
  </script>`;
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('<head>'));
  const {frameTree} = await call('Page.getFrameTree');
  await call('Page.setDocumentContent', {frameId: frameTree.frame.id, html: page.replace('<head>', '<head>' + bridge)});
  assert.equal(await run('document.querySelector(".demo") === null'), true);
  assert.equal(await run('document.documentElement.hasAttribute("data-standalone")'), false);
  assert.match(await run(element('#host-guide') + '.textContent'), /确认后回到当前手写白板/);
  assert.equal(await run(element(mode('draw')) + '.disabled'), true);
  await run('window.connect()');
  await eventually(() => run('!' + element(mode('draw')) + '.disabled'), 'SDK 连接');
  await capture('tape-host-wide');
  await viewport(320, 500);
  assert.equal(await run('document.documentElement.scrollWidth === document.documentElement.clientWidth'), true);
  await run('document.documentElement.style.colorScheme = "dark"');
  await capture('tape-host-narrow-dark');
  await click('[data-color="#416653"]');
  await click('[data-pattern="dot"]');
  assert.deepEqual(await run('window.calls'), []);

  for (const value of ['draw', 'practice', 'erase', 'coverAll']) {
    await click(mode(value));
    const readCalls = await run('window.calls');
    assert.deepEqual(readCalls.at(-1), {
      method: 'whiteboard.activate',
      payload: {mode: value, color: '#416653', pattern: 'dot', label: '揭晓'},
    });
    await click(mode(value));
    assert.equal(await run('window.calls.length'), readCalls.length);
    if (value === 'practice') {
      await run('window.fail(new Error("模拟白板失去焦点"))');
      await eventually(() => run('!' + element(mode(value)) + '.disabled'), '错误后恢复');
      assert.match(await run(element('#host-status') + '.textContent'), /模拟白板失去焦点/);
      await click(mode(value));
      assert.deepEqual((await run('window.calls')).slice(-2), [readCalls.at(-1), readCalls.at(-1)]);
    }
    await run('window.accept(true)');
    await eventually(() => run('!' + element(mode(value)) + '.disabled'), '宿主响应');
  }

  await click('[data-color="#A34B3C"]');
  await click('[data-pattern="stripe"]');
  await click(mode('draw'));
  assert.deepEqual((await run('window.calls')).at(-1).payload, {
    mode: 'draw', color: '#A34B3C', pattern: 'stripe', label: '揭晓',
  });
  await run('window.accept(true)');

  await viewport(1000, 730);
  await call('Page.navigate', {url: new URL('../index.html', import.meta.url).href});
  await eventually(() => run('document.querySelectorAll(".tape").length === 3'), '独立练习纸初始化');
  assert.equal(await run('typeof window.lionote'), 'undefined');
  assert.equal(await run(element(mode('draw')) + '.getClientRects().length'), 0);
  assert.match(await run(element('header .standalone-only') + '.textContent'), /仅为演示/);
  assert.deepEqual(await visibleStates(), [false, false, false]);
  assert.equal(await run('document.querySelectorAll("[data-answer][aria-hidden=true]").length'), 3);
  await capture('tape-demo-wide');

  await click(tape(2));
  assert.deepEqual(await visibleStates(), [false, true, false]);
  assert.equal(await run(element('[data-answer="2"]') + '.hasAttribute("aria-hidden")'), false);
  await click(tape(2));
  assert.deepEqual(await visibleStates(), [false, false, false]);
  await click(tape(1));
  await click(tape(3));
  await click('#demo-cover-all');
  assert.deepEqual(await visibleStates(), [false, false, false]);

  await click('[data-color="#416653"]');
  await click('[data-pattern="dot"]');
  await click('[data-demo-mode="draw"]');
  const {x, y} = await run('document.getElementById("demo-paper").getBoundingClientRect().toJSON()');
  await point('mousePressed', x + 185, y + 78);
  await point('mouseMoved', x + 60, y + 43);
  await point('mouseReleased', x + 60, y + 43);
  await eventually(() => run(element(tape(4)) + ' !== null'), '反向拖框生成胶带');
  assert.equal(await run(element(tape(4)) + '.style.getPropertyValue("--color")'), '#416653');
  await point('mousePressed', x + 75, y + 135);
  await point('mouseReleased', x + 76, y + 136);
  assert.deepEqual(await visibleStates(), [false, false, false, false]);
  await click('[data-demo-mode="erase"]');
  await click(tape(4));
  await click(tape(1));
  assert.equal(await run(element(tape(1)) + ' === null'), true);
  assert.equal(await run(element(tape(4)) + ' === null'), true);
  await click('#demo-reset');
  assert.deepEqual(await visibleStates(), [false, false, false]);

  await viewport(320, 820);
  assert.equal(await run('document.documentElement.scrollWidth === document.documentElement.clientWidth'), true);
  await run('document.documentElement.style.colorScheme = "dark"');
  await click(tape(3));
  assert.deepEqual(await visibleStates(), [false, false, true]);
  await capture('tape-demo-narrow-dark');
  console.log('胶带浏览器测试通过：宿主配置页、SDK 调用、独立演示和窄窗口。');
} finally {
  socket?.close();
  browser.kill();
  await stopped;
  await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
