/* 户外导航内嵌工具与归位布局测试：航点/笔记/沸水与闪电/清单/月相/测量/太阳能/金属/二维码 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9342;
const BASE = 'http://127.0.0.1:8321';
const OUT = path.join(HERE, 'shots-extras');
fs.mkdirSync(OUT, { recursive: true });

const INIT = `
try { localStorage.clear(); } catch (e) {}
window.__saved = [];
window.AndroidBridge = {
  platform(){ return 'android'; }, version(){ return '1.6'; }, vibrate(){}, toast(){},
  hasFlash(){ return false; }, torchOn(){ return 'noflash'; }, torchOff(){}, torchState(){ return false; },
  keepScreenOn(){}, beginTrack(){ return 'ok'; }, endTrack(){},
  trackState(){ return '{"tracking":false,"service":false,"session":1,"count":0,"dist":0,"maxAlt":null,"lat":null,"lon":null}'; },
  trackSince(){ return '[]'; }, clearTrack(){}, setRecording(){}, exportGpx(){ return 'ok'; },
  openMap(lat, lon, name){ window.__lastMap = {lat:lat, lon:lon, name:name}; return 'amap'; },
  saveFile(name, mime, b64){ window.__saved.push({name:name, mime:mime, b64:b64}); return '已保存：' + name; },
  magnetometer(){ return JSON.stringify({has:true, x:20, y:30, z:40, magnitude:Math.sqrt(20*20+30*30+40*40)}); },
  sensorStatus(){ return JSON.stringify({accelerometer:true, magnetometer:true, gyroscope:false, pressure:true}); }
};
`;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, timeout = 15000, gap = 200) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { const v = await fn(); if (v) return v; } catch (e) { }
    await sleep(gap);
  }
  throw new Error('等待超时');
}

const prof = path.join(OUT, '.prof-' + Date.now());
const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--disable-extensions',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + prof,
  '--no-first-run', '--no-default-browser-check', '--window-size=390,844', 'about:blank'
], { stdio: 'ignore' });

let ws, msgId = 0;
const pending = new Map();
const errors = [];
const results = [];
function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('页面异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? '  ' + detail : ''));
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
}

try {
  const list = await waitFor(async () => {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const j = await r.json();
    return j.find(t => t.type === 'page');
  });
  ws = new WebSocket(list.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(m.error.message)) : resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails?.exception?.description || 'unknown');
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(m.params.args.map(a => a.description || a.value).join(' '));
    }
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setGeolocationOverride', { latitude: 39.9042, longitude: 116.4074, accuracy: 8 });
  await send('Browser.grantPermissions', { origin: BASE, permissions: ['geolocation'] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
  await send('Page.navigate', { url: BASE + '/index.html?debug=1#tools' });
  await waitFor(async () => await evaluate('document.readyState === "complete" && !!window.__fkExtras && !!document.getElementById("fkExtras")'), 30000, 250);
  await sleep(700);

  const sectionIds = ['waypoints','notes','boil','packing','moon','measure','solar','metal','qr'];
  const missing = await evaluate(`(${JSON.stringify(sectionIds)}).filter(id => !document.getElementById(id))`);
  check('工具模块 9 个板块都存在', missing.length === 0, missing.join(','));
  check('环境计算和传感器自检模块已移除', await evaluate('!document.getElementById("calc") && !document.getElementById("diag") && !document.getElementById("feelsOut") && !document.getElementById("diagList")'));
  check('工具页已不再包含植物发现记录', await evaluate('!document.getElementById("finds") && !document.getElementById("findList")'));
  const overflowExpr = 'document.documentElement.scrollWidth <= window.innerWidth + 1 && document.getElementById("main").scrollWidth <= document.getElementById("main").clientWidth + 1';
  const overflowDetail = '(() => { var m = document.getElementById("main"); return document.documentElement.scrollWidth + "/" + window.innerWidth + " · main " + m.scrollWidth + "/" + m.clientWidth; })()';

  await evaluate('document.querySelector(\'.tab[data-target="now"]\').click()');
  await sleep(200);
  check('月相与月出月落位于日照卡片下方', await evaluate('document.getElementById("moon").closest(".page").id === "page-now" && document.getElementById("moon").previousElementSibling.contains(document.getElementById("sunChip"))'));
  check('现在页无横向溢出', await evaluate(overflowExpr), await evaluate(overflowDetail));

  await evaluate('document.querySelector(\'.tab[data-target="back"]\').click()');
  await sleep(200);
  check('收藏点/航点已并入返程导航', await evaluate('document.getElementById("waypoints").closest(".page").id === "page-back" && document.getElementById("waypoints").previousElementSibling.contains(document.getElementById("backChip"))'));
  check('返回页无横向溢出', await evaluate(overflowExpr), await evaluate(overflowDetail));

  await evaluate('document.querySelector(\'.tab[data-target="tools"]\').click()');
  await sleep(200);
  check('打包清单位于出发前清单前面', await evaluate('document.getElementById("packing").closest(".page").id === "page-tools" && document.getElementById("packing").nextElementSibling.contains(document.getElementById("checkCount"))'));
  check('离线笔记位于二维码分享前面', await evaluate('document.getElementById("notes").nextElementSibling && document.getElementById("notes").nextElementSibling.id === "qr"'));
  check('沸水计时与闪电距离位于离线笔记前面', await evaluate('document.getElementById("boil").nextElementSibling && document.getElementById("boil").nextElementSibling.id === "notes"'));
  check('求生计算器位于摩斯电码前面', await evaluate('document.getElementById("inWeight").closest(".card").nextElementSibling.contains(document.getElementById("morseHint"))'));
  check('工具页无横向溢出', await evaluate(overflowExpr), await evaluate(overflowDetail));
  for (const w of [360, 320]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(250);
    check('工具页宽度 ' + w + ' 无横向溢出', await evaluate(overflowExpr), await evaluate(overflowDetail));
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(150);
  await evaluate('document.getElementById("fkExtras").scrollIntoView({block:"start"})');
  await sleep(300);
  await shot('extras-top');

  // 航点
  await evaluate('window.__fkExtras.setPos(39.9042, 116.4074)');
  await evaluate('document.getElementById("wpName").value="山泉"; document.getElementById("btnAddWp").click()');
  await sleep(900);
  check('用当前位置添加航点', await evaluate('document.querySelectorAll("#wpList .item").length') === 1 && await evaluate('document.getElementById("wpCount").textContent').then(t => t.indexOf('1') >= 0));
  await evaluate('document.getElementById("btnMarkSignal").click()');
  await sleep(900);
  check('标记最后信号点', await evaluate('document.querySelectorAll("#wpList .item").length') === 2 && await evaluate('document.getElementById("wpList").textContent').then(t => t.indexOf('最后信号点') >= 0));
  await evaluate('document.querySelector("#wpList [data-wp-target]").click()');
  check('设为目标后显示目标距离/方位', await evaluate('document.getElementById("targetInfo").hidden === false && document.getElementById("targetInfo").textContent.indexOf("距离") >= 0'));

  // 笔记
  await evaluate('document.getElementById("noteText").value="这里有水源"; document.getElementById("btnAddNote").click()');
  await sleep(900);
  check('添加离线笔记（带坐标）', await evaluate('document.querySelectorAll("#noteList .item").length') === 1 && await evaluate('document.getElementById("noteList").textContent').then(t => t.indexOf('这里有水源') >= 0));
  await evaluate('document.getElementById("btnExportNotes").click()');
  await sleep(200);
  check('笔记导出走原生 saveFile', await evaluate('window.__saved.some(x => x.name && x.name.indexOf("fieldkit-notes-") === 0)'));

  // 沸水计时 / 闪电距离
  await evaluate('document.getElementById("boilAlt").value="2000"; document.getElementById("boilAlt").dispatchEvent(new Event("input"))');
  check('沸点按海拔计算', await evaluate('document.getElementById("boilOut").textContent').then(t => t.indexOf('93.0') >= 0 || t.indexOf('93.') >= 0), await evaluate('document.getElementById("boilOut").textContent'));
  await evaluate('document.getElementById("btnBoilStart").click()');
  check('沸水计时启动', await evaluate('document.getElementById("boilTimer").textContent').then(t => t.indexOf('秒') >= 0), await evaluate('document.getElementById("boilTimer").textContent'));
  await evaluate('document.getElementById("btnLightning").click()'); await sleep(120);
  await evaluate('document.getElementById("btnLightning").click()');
  check('闪电距离计时', await evaluate('document.getElementById("lightningOut").textContent').then(t => t.indexOf('秒') >= 0 && t.indexOf('km') >= 0), await evaluate('document.getElementById("lightningOut").textContent'));

  // 打包清单
  check('默认打包清单已创建', await evaluate('document.querySelectorAll("#packSelect option").length') >= 2);
  await evaluate('document.getElementById("packItemName").value="头灯"; document.getElementById("packItemWeight").value="0.2"; document.getElementById("btnAddPackItem").click()');
  check('添加打包物品并计算总重', await evaluate('document.getElementById("packTotal").textContent').then(t => parseFloat(t) > 0) && await evaluate('document.getElementById("packItems").textContent').then(t => t.indexOf('头灯') >= 0));

  // 月相
  const moon = await evaluate('(() => { var p = window.__fkExtras.moonPhase(new Date(2026,11,22,12)); return {name:p.name, illum:p.illum, rise:document.getElementById("moonRise").textContent}; })()');
  check('月相计算与月出月落显示', !!moon.name && moon.illum >= 0 && moon.illum <= 1 && moon.rise !== '—', JSON.stringify(moon));

  // 测量 / 方向传感器
  await evaluate('document.getElementById("heightDist").value="10"; document.getElementById("heightAngle").value="20"; document.getElementById("heightEye").value="1.6"; document.getElementById("heightDist").dispatchEvent(new Event("input"))');
  check('测高计算', await evaluate('document.getElementById("heightOut").textContent').then(t => t.indexOf('5.2') >= 0), await evaluate('document.getElementById("heightOut").textContent'));
  await evaluate(`(() => { var e = new Event('deviceorientation'); Object.defineProperties(e, {alpha:{value:0}, beta:{value:10}, gamma:{value:5}, absolute:{value:true}}); window.dispatchEvent(e); })()`);
  check('水平仪读取方向传感器', await evaluate('document.getElementById("tiltBeta").textContent === "10.0°" && document.getElementById("tiltGamma").textContent === "5.0°"'), await evaluate('document.getElementById("tiltBeta").textContent + " / " + document.getElementById("tiltGamma").textContent'));

  // 太阳能 / 金属
  check('太阳方位与高度已计算', await evaluate('document.getElementById("sunAz").textContent !== "—" && document.getElementById("sunAlt").textContent !== "—"'), await evaluate('document.getElementById("sunAz").textContent + " / " + document.getElementById("sunAlt").textContent'));
  await sleep(600);
  check('金属探测读取原生磁力计', await evaluate('document.getElementById("metalChip").textContent === "在线" && document.getElementById("metalValue").textContent.indexOf("磁场") >= 0'), await evaluate('document.getElementById("metalValue").textContent'));
  await evaluate('document.getElementById("btnMetalCal").click()');
  check('金属探测基线校准', await evaluate('document.getElementById("metalValue").textContent.indexOf("相对基线") >= 0'), await evaluate('document.getElementById("metalValue").textContent'));

  // 二维码
  await evaluate('document.getElementById("qrText").value="坐标：39.9042, 116.4074"; document.getElementById("btnQrMake").click()');
  await sleep(200);
  check('二维码生成并显示', await evaluate('!!document.querySelector("#qrBox img") && document.querySelector("#qrBox img").src.indexOf("data:image/png") === 0'));
  await evaluate('document.getElementById("btnQrSave").click()');
  await sleep(200);
  check('二维码保存走原生 saveFile', await evaluate('window.__saved.some(x => x.name && x.name.indexOf("fieldkit-qr-") === 0)'));

  check('全程无 JS 异常', errors.length === 0, errors.slice(0, 3).join(' | '));
  const failed = results.filter(r => !r.ok);
  console.log(`\n结果：${results.length - failed.length}/${results.length} 项通过`);
  fs.writeFileSync(path.join(OUT, 'extras-report.json'), JSON.stringify(results, null, 2));
  process.exitCode = failed.length ? 1 : 0;
} catch (e) {
  console.error('测试中断:', e.message);
  console.error('已收集错误:', errors.slice(0, 5));
  process.exitCode = 2;
} finally {
  try { ws && ws.close(); } catch (e) {}
  proc.kill();
}
