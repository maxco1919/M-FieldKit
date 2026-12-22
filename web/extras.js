/* 户外导航内置工具：航点 / 笔记 / 清单 / 天文 / 测量 / 二维码 */
(function () {
  'use strict';
  var KEY = 'fieldkit.extras.v1';
  var $ = function (id) { return document.getElementById(id); };
  var B = window.AndroidBridge || null;
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var DB = { waypoints: [], notes: [], finds: [], packing: [], settings: {} };
  var lastPos = null;
  var heading = null, beta = 0, gamma = 0;
  var metalBaseline = null;
  var boilTimerId = null, boilRemain = 0;
  var lightningStart = null;
  var qrDataUrl = '';
  var lastQr = '';
  var toastTimer = null;

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (d && typeof d === 'object') {
        DB.waypoints = Array.isArray(d.waypoints) ? d.waypoints : [];
        DB.notes = Array.isArray(d.notes) ? d.notes : [];
        DB.finds = Array.isArray(d.finds) ? d.finds : [];
        DB.packing = Array.isArray(d.packing) ? d.packing : [];
        DB.settings = d.settings && typeof d.settings === 'object' ? d.settings : {};
      }
    } catch (e) {}
    if (DB.settings.lastPos) lastPos = DB.settings.lastPos;
    if (!DB.packing.length) {
      DB.packing = [
        { id: 'day', name: '单日徒步', items: [
          { id: 'w1', name: '饮用水', weight: 1.5, checked: false },
          { id: 'w2', name: '雨衣/保暖层', weight: 0.4, checked: false },
          { id: 'w3', name: '头灯', weight: 0.1, checked: false },
          { id: 'w4', name: '急救包', weight: 0.3, checked: false },
          { id: 'w5', name: '食物', weight: 0.6, checked: false }
        ]},
        { id: 'camp', name: '露营过夜', items: [
          { id: 'c1', name: '帐篷', weight: 2.0, checked: false },
          { id: 'c2', name: '睡袋', weight: 1.2, checked: false },
          { id: 'c3', name: '防潮垫', weight: 0.4, checked: false },
          { id: 'c4', name: '炉具+气罐', weight: 0.7, checked: false },
          { id: 'c5', name: '饮用水', weight: 3.0, checked: false }
        ]}
      ];
      save();
    }
    metalBaseline = typeof DB.settings.metalBaseline === 'number' ? DB.settings.metalBaseline : null;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {}
  }
  function uid(prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wrap360(d) { return ((d % 360) + 360) % 360; }
  function wrap180(d) { var x = wrap360(d); return x > 180 ? x - 360 : x; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(t) { var d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function fmtCoord(lat, lon) { return (lat == null || lon == null) ? '无坐标' : lat.toFixed(5) + ', ' + lon.toFixed(5); }
  function haversine(lat1, lon1, lat2, lon2) {
    var p1 = lat1 * D2R, p2 = lat2 * D2R, dp = (lat2 - lat1) * D2R, dl = (lon2 - lon1) * D2R;
    var a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function bearing(lat1, lon1, lat2, lon2) {
    var p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
    var y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return wrap360(Math.atan2(y, x) * R2D);
  }
  function toast(msg) {
    if (B && typeof B.toast === 'function') B.toast(msg);
    var status = $('globalStatus');
    if (status) status.textContent = msg;
    var el = $('toast');
    if (el) {
      el.textContent = msg;
      el.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2200);
    }
  }
  function b64(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
    return btoa(bin);
  }
  function saveText(name, text, mime) {
    if (B && typeof B.saveFile === 'function') {
      var msg = B.saveFile(name, mime || 'application/json', b64(text));
      toast(msg || '已导出');
      return;
    }
    var blob = new Blob([text], { type: mime || 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('已导出 ' + name);
  }

  /* ---------------- 定位 ---------------- */
  function renderAll() {
    renderWaypoints(); renderNotes(); renderPacking(); renderMoon();
    renderSolar(); renderMeasure(); renderBoil();
  }
  function setPos(p) {
    lastPos = { lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude, acc: p.coords.accuracy, t: Date.now() };
    DB.settings.lastPos = lastPos; save();
    updateGlobalStatus();
    renderAll();
  }
  function getPosition() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) { resolve(lastPos); return; }
      navigator.geolocation.getCurrentPosition(function (p) { setPos(p); resolve(lastPos); },
        function () { resolve(lastPos); }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
    });
  }
  function updateGlobalStatus() {
    var el = $('globalStatus'); if (!el) return;
    var parts = [];
    parts.push(lastPos ? '定位：' + fmtCoord(lastPos.lat, lastPos.lon) + '（±' + Math.round(lastPos.acc || 0) + 'm）' : '定位：等待信号');
    parts.push(heading == null ? '方向：等待传感器' : '方向：' + Math.round(heading) + '°');
    el.textContent = parts.join(' · ');
  }
  if (navigator.geolocation) {
    navigator.geolocation.watchPosition(setPos, function () {}, { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 });
  }

  /* ---------------- 航点 ---------------- */
  function renderWaypoints() {
    var list = $('wpList'), count = $('wpCount');
    if (!list) return;
    if (count) count.textContent = DB.waypoints.length + ' 个';
    var target = DB.waypoints.find(function (w) { return w.id === DB.settings.targetId; });
    var ti = $('targetInfo');
    if (ti) {
      if (target) {
        ti.hidden = false;
        var dist = lastPos ? haversine(lastPos.lat, lastPos.lon, target.lat, target.lon) : null;
        var brg = lastPos ? bearing(lastPos.lat, lastPos.lon, target.lat, target.lon) : null;
        ti.innerHTML = '<b>当前目标：' + esc(target.name) + '</b><br>' +
          (dist == null ? '等待定位…' : '距离 ' + Math.round(dist) + ' m · 方位 ' + Math.round(brg) + '°') +
          ' · ' + fmtCoord(target.lat, target.lon);
      } else { ti.hidden = true; }
    }
    if (!DB.waypoints.length) { list.innerHTML = '<p class="hint">还没有航点。</p>'; return; }
    list.innerHTML = DB.waypoints.map(function (w) {
      var d = lastPos ? haversine(lastPos.lat, lastPos.lon, w.lat, w.lon) : null;
      var b = lastPos ? bearing(lastPos.lat, lastPos.lon, w.lat, w.lon) : null;
      var tag = w.type === 'signal' ? '最后信号点' : '航点';
      return '<div class="item"><div class="name">' + esc(w.name) + ' <span class="chip">' + tag + '</span></div>' +
        '<div class="meta">' + fmtCoord(w.lat, w.lon) + (w.alt != null ? ' · 海拔 ' + Math.round(w.alt) + 'm' : '') +
        (d != null ? ' · 距此 ' + Math.round(d) + 'm / ' + Math.round(b) + '°' : '') + '</div>' +
        (w.note ? '<div class="meta">' + esc(w.note) + '</div>' : '') +
        '<div class="meta">' + fmtTime(w.t) + '</div>' +
        '<div class="actions"><button data-wp-target="' + w.id + '">设为目标</button>' +
        '<button data-wp-map="' + w.id + '">地图</button>' +
        '<button class="danger" data-wp-del="' + w.id + '">删除</button></div></div>';
    }).join('');
  }
  function addWaypoint(type) {
    var nameEl = $('wpName'), noteEl = $('wpNote');
    var name = (nameEl && nameEl.value.trim()) || (type === 'signal' ? '最后信号点' : '未命名航点');
    getPosition().then(function (pos) {
      if (!pos) { toast('还没有定位，请到户外等待 GPS 信号'); return; }
      DB.waypoints.unshift({ id: uid('wp'), name: name, note: noteEl ? noteEl.value.trim() : '', lat: pos.lat, lon: pos.lon, alt: pos.alt, t: Date.now(), type: type || 'waypoint' });
      save(); if (nameEl) nameEl.value = ''; if (noteEl) noteEl.value = '';
      renderWaypoints(); toast('已添加：' + name);
    });
  }
  if ($('btnAddWp')) $('btnAddWp').addEventListener('click', function () { addWaypoint('waypoint'); });
  if ($('btnMarkSignal')) $('btnMarkSignal').addEventListener('click', function () { addWaypoint('signal'); });
  if ($('wpList')) $('wpList').addEventListener('click', function (ev) {
    var t = ev.target.closest('button'); if (!t) return;
    var id = t.getAttribute('data-wp-target') || t.getAttribute('data-wp-map') || t.getAttribute('data-wp-del');
    if (!id) return;
    if (t.hasAttribute('data-wp-target')) { DB.settings.targetId = id; save(); renderWaypoints(); }
    else if (t.hasAttribute('data-wp-map')) {
      var w = DB.waypoints.find(function (x) { return x.id === id; });
      if (w && B && typeof B.openMap === 'function') B.openMap(w.lat, w.lon, w.name);
      else toast('当前环境不支持打开地图');
    } else if (t.hasAttribute('data-wp-del')) {
      DB.waypoints = DB.waypoints.filter(function (x) { return x.id !== id; });
      if (DB.settings.targetId === id) DB.settings.targetId = null;
      save(); renderWaypoints();
    }
  });

  /* ---------------- 笔记 ---------------- */
  function renderNotes() {
    var list = $('noteList'), count = $('noteCount');
    if (!list) return;
    if (count) count.textContent = DB.notes.length + ' 条';
    if (!DB.notes.length) { list.innerHTML = '<p class="hint">还没有笔记。</p>'; return; }
    list.innerHTML = DB.notes.map(function (n) {
      return '<div class="item"><div class="meta">' + fmtTime(n.t) + ' · ' + fmtCoord(n.lat, n.lon) + '</div>' +
        '<div class="name">' + esc(n.text) + '</div>' +
        '<div class="actions"><button class="danger" data-note-del="' + n.id + '">删除</button></div></div>';
    }).join('');
  }
  if ($('btnAddNote')) $('btnAddNote').addEventListener('click', function () {
    var ta = $('noteText'); var text = ta ? ta.value.trim() : '';
    if (!text) { toast('先写点内容'); return; }
    getPosition().then(function (pos) {
      DB.notes.unshift({ id: uid('note'), text: text, lat: pos ? pos.lat : null, lon: pos ? pos.lon : null, t: Date.now() });
      save(); if (ta) ta.value = ''; renderNotes(); toast('已保存笔记');
    });
  });
  if ($('btnExportNotes')) $('btnExportNotes').addEventListener('click', function () {
    saveText('fieldkit-notes-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(DB.notes, null, 2), 'application/json');
  });
  if ($('noteList')) $('noteList').addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-note-del]'); if (!t) return;
    DB.notes = DB.notes.filter(function (x) { return x.id !== t.getAttribute('data-note-del'); }); save(); renderNotes();
  });

  /* ---------------- 沸水计时 / 闪电距离 ---------------- */
  function renderBoil() {
    var alt = parseFloat($('boilAlt') && $('boilAlt').value) || 0;
    var bp = 100 - alt / 285;
    if ($('boilOut')) $('boilOut').textContent = '沸点：' + bp.toFixed(1) + '°C';
    return alt;
  }
  if ($('boilAlt')) $('boilAlt').addEventListener('input', renderBoil);
  function beep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      var ctx = new Ctx(), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.2, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      o.start(); o.stop(ctx.currentTime + 0.4);
      setTimeout(function () { try { ctx.close(); } catch (e) {} }, 600);
    } catch (e) {}
  }
  if ($('btnBoilStart')) $('btnBoilStart').addEventListener('click', function () {
    if (boilTimerId) { clearInterval(boilTimerId); boilTimerId = null; if ($('boilTimer')) $('boilTimer').textContent = '已停止'; return; }
    var alt = renderBoil();
    boilRemain = alt > 2000 ? 180 : (alt > 1000 ? 120 : 60);
    if ($('boilTimer')) $('boilTimer').textContent = boilRemain + ' 秒';
    boilTimerId = setInterval(function () {
      boilRemain--;
      if ($('boilTimer')) $('boilTimer').textContent = boilRemain > 0 ? boilRemain + ' 秒' : '完成';
      if (boilRemain <= 0) { clearInterval(boilTimerId); boilTimerId = null; beep(); }
    }, 1000);
  });
  if ($('btnLightning')) $('btnLightning').addEventListener('click', function () {
    if (lightningStart == null) {
      lightningStart = performance.now();
      if ($('lightningOut')) $('lightningOut').textContent = '计时中…听到雷声再点';
      $('btnLightning').textContent = '听到雷声';
    } else {
      var sec = (performance.now() - lightningStart) / 1000;
      lightningStart = null;
      if ($('lightningOut')) $('lightningOut').textContent = sec.toFixed(1) + ' 秒 · 约 ' + (sec * 343 / 1000).toFixed(1) + ' km';
      $('btnLightning').textContent = '看到闪电';
    }
  });

  /* ---------------- 打包清单 ---------------- */
  function currentPack() { return DB.packing.find(function (p) { return p.id === DB.settings.packId; }) || DB.packing[0] || null; }
  function renderPacking() {
    var sel = $('packSelect'), itemsEl = $('packItems'), totalEl = $('packTotal');
    if (!sel) return;
    sel.innerHTML = DB.packing.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('');
    var cur = currentPack();
    if (cur) sel.value = cur.id;
    if (!cur) { itemsEl.innerHTML = '<p class="hint">还没有清单。</p>'; if (totalEl) totalEl.textContent = '0 kg'; return; }
    var total = 0;
    itemsEl.innerHTML = cur.items.map(function (it) {
      total += Number(it.weight) || 0;
      return '<div class="item"><div class="rowline"><input type="checkbox" data-pack-check="' + it.id + '"' + (it.checked ? ' checked' : '') + '>' +
        '<span class="nm">' + esc(it.name) + '</span><span class="wt">' + (Number(it.weight) || 0).toFixed(2) + ' kg</span>' +
        '<button class="danger" data-pack-del="' + it.id + '" style="min-height:30px;padding:0 8px;border:1px solid var(--line);border-radius:8px;background:transparent;color:var(--danger)">删除</button></div></div>';
    }).join('') || '<p class="hint">清单是空的。</p>';
    if (totalEl) totalEl.textContent = total.toFixed(2) + ' kg';
  }
  if ($('packSelect')) $('packSelect').addEventListener('change', function () { DB.settings.packId = this.value; save(); renderPacking(); });
  if ($('btnNewPack')) $('btnNewPack').addEventListener('click', function () { var r = $('packNewRow'); if (r) r.hidden = !r.hidden; });
  if ($('btnCreatePack')) $('btnCreatePack').addEventListener('click', function () {
    var name = ($('packNewName') && $('packNewName').value.trim()) || '新清单';
    var p = { id: uid('pack'), name: name, items: [] };
    DB.packing.push(p); DB.settings.packId = p.id; save(); if ($('packNewName')) $('packNewName').value = '';
    if ($('packNewRow')) $('packNewRow').hidden = true; renderPacking(); toast('已创建：' + name);
  });
  if ($('btnAddPackItem')) $('btnAddPackItem').addEventListener('click', function () {
    var cur = currentPack(); if (!cur) { toast('先创建清单'); return; }
    var name = ($('packItemName') && $('packItemName').value.trim()) || '物品';
    var weight = parseFloat($('packItemWeight') && $('packItemWeight').value) || 0;
    cur.items.push({ id: uid('item'), name: name, weight: weight, checked: false }); save();
    if ($('packItemName')) $('packItemName').value = ''; if ($('packItemWeight')) $('packItemWeight').value = '';
    renderPacking();
  });
  if ($('btnDeletePack')) $('btnDeletePack').addEventListener('click', function () {
    var cur = currentPack(); if (!cur || !window.confirm('删除清单「' + cur.name + '」？')) return;
    DB.packing = DB.packing.filter(function (p) { return p.id !== cur.id; });
    DB.settings.packId = DB.packing[0] ? DB.packing[0].id : null; save(); renderPacking();
  });
  if ($('packItems')) $('packItems').addEventListener('change', function (ev) {
    var cb = ev.target.closest('[data-pack-check]'); if (!cb) return;
    var cur = currentPack(); if (!cur) return;
    var it = cur.items.find(function (x) { return x.id === cb.getAttribute('data-pack-check'); });
    if (it) { it.checked = cb.checked; save(); }
  });
  if ($('packItems')) $('packItems').addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-pack-del]'); if (!btn) return;
    var cur = currentPack(); if (!cur) return;
    cur.items = cur.items.filter(function (x) { return x.id !== btn.getAttribute('data-pack-del'); }); save(); renderPacking();
  });

  /* ---------------- 天文：月相 / 太阳 ---------------- */
  function toJulian(date) { return date.valueOf() / 86400000 + 2440587.5; }
  function moonPhase(date) {
    var jd = toJulian(date), syn = 29.530588853;
    var age = ((jd - 2451550.1) % syn + syn) % syn;
    var frac = age / syn;
    var illum = (1 - Math.cos(2 * Math.PI * frac)) / 2;
    var names = ['新月', '娥眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'];
    var idx = Math.round(frac * 8) % 8;
    var icons = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
    return { age: age, frac: frac, illum: illum, name: names[idx], icon: icons[idx] };
  }
  function moonAltitude(date, lat, lon) {
    var d = toJulian(date) - 2451545.0;
    var e = 23.4397 * D2R;
    var L = (218.316 + 13.176396 * d) * D2R;
    var M = (134.963 + 13.064993 * d) * D2R;
    var F = (93.272 + 13.229350 * d) * D2R;
    var l = L + 6.289 * D2R * Math.sin(M);
    var b = 5.128 * D2R * Math.sin(F);
    var ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
    var dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
    var H = (280.16 + 360.9856235 * d) * D2R - (-lon * D2R) - ra;
    var alt = Math.asin(Math.sin(lat * D2R) * Math.sin(dec) + Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(H));
    return alt * R2D;
  }
  function moonRiseSet(date, lat, lon) {
    var start = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    var end = start + 86400000;
    var step = 10 * 60000, prev = null, prevT = start, rise = null, set = null;
    for (var t = start; t <= end; t += step) {
      var alt = moonAltitude(new Date(t), lat, lon);
      if (prev !== null) {
        if (prev < -0.833 && alt >= -0.833 && !rise) rise = t;
        if (prev >= -0.833 && alt < -0.833 && !set) set = t;
      }
      prev = alt; prevT = t;
    }
    function fmt(t) { if (t == null) return '—'; var d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
    return { rise: rise ? fmt(rise) : '—', set: set ? fmt(set) : '—' };
  }
  function renderMoon() {
    var now = new Date(), ph = moonPhase(now);
    if ($('moonDate')) $('moonDate').textContent = now.getMonth() + 1 + '/' + now.getDate();
    if ($('moonIcon')) $('moonIcon').textContent = ph.icon;
    if ($('moonPhase')) $('moonPhase').textContent = ph.name;
    if ($('moonIllum')) $('moonIllum').textContent = '月龄 ' + ph.age.toFixed(1) + ' 天 · 照亮 ' + Math.round(ph.illum * 100) + '%';
    if (lastPos) {
      var rs = moonRiseSet(now, lastPos.lat, lastPos.lon);
      if ($('moonRise')) $('moonRise').textContent = rs.rise;
      if ($('moonSet')) $('moonSet').textContent = rs.set;
    } else {
      if ($('moonRise')) $('moonRise').textContent = '需定位';
      if ($('moonSet')) $('moonSet').textContent = '需定位';
    }
  }
  function solarPosition(date, lat, lon) {
    var start = new Date(date.getFullYear(), 0, 0);
    var doy = Math.floor((date - start) / 86400000);
    var hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
    var g = 2 * Math.PI / 365 * (doy - 1 + (hour - 12) / 24);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var tz = -date.getTimezoneOffset() / 60;
    var tst = hour * 60 + eq + 4 * lon - 60 * tz;
    var ha = (tst / 4 - 180) * D2R;
    var latR = lat * D2R;
    var cosZen = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
    var alt = Math.asin(clamp(cosZen, -1, 1)) * R2D;
    var az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) * R2D + 180;
    return { alt: alt, az: wrap360(az) };
  }
  function renderSolar() {
    if (!lastPos) {
      if ($('sunAz')) $('sunAz').textContent = '需定位';
      if ($('sunAlt')) $('sunAlt').textContent = '—';
      if ($('solarDiff')) $('solarDiff').textContent = '等待定位…';
      if ($('solarChip')) $('solarChip').textContent = '需定位';
      return;
    }
    var sp = solarPosition(new Date(), lastPos.lat, lastPos.lon);
    if ($('sunAz')) $('sunAz').textContent = Math.round(sp.az) + '°';
    if ($('sunAlt')) $('sunAlt').textContent = Math.round(sp.alt) + '°';
    if (heading == null) {
      if ($('solarDiff')) $('solarDiff').textContent = '太阳方位 ' + Math.round(sp.az) + '°；等待方向传感器…';
      if ($('solarChip')) $('solarChip').textContent = '等待方向';
      return;
    }
    var diff = wrap180(sp.az - heading);
    var ad = Math.abs(diff);
    if ($('solarChip')) $('solarChip').textContent = ad <= 10 ? '已对准' : '待调整';
    if ($('solarDiff')) $('solarDiff').textContent = '手机朝向 ' + Math.round(heading) + '° · 太阳方位 ' + Math.round(sp.az) + '° · ' + (ad <= 10 ? '已对准（误差 ' + Math.round(ad) + '°）' : (diff > 0 ? '向右转 ' : '向左转 ') + Math.round(ad) + '°');
  }
  if ($('btnSolarRefresh')) $('btnSolarRefresh').addEventListener('click', renderSolar);
  if ($('btnSolarEnable')) $('btnSolarEnable').addEventListener('click', enableOrientation);

  /* ---------------- 方向传感器 / 水平仪 / 测高 ---------------- */
  function onOrient(e) {
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) heading = wrap360(e.webkitCompassHeading);
    else if (typeof e.alpha === 'number' && (e.absolute === true || heading == null)) heading = wrap360(360 - e.alpha);
    if (typeof e.beta === 'number') beta = e.beta;
    if (typeof e.gamma === 'number') gamma = e.gamma;
    if ($('orientChip')) $('orientChip').textContent = '传感器在线';
    renderMeasure(); updateGlobalStatus(); renderSolar();
  }
  function enableOrientation() {
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().then(function (res) {
        if (res === 'granted') { window.addEventListener('deviceorientation', onOrient, true); window.addEventListener('deviceorientationabsolute', onOrient, true); }
        else toast('未授予方向传感器权限');
      }).catch(function () { toast('方向传感器不可用'); });
      return;
    }
    window.addEventListener('deviceorientation', onOrient, true);
    window.addEventListener('deviceorientationabsolute', onOrient, true);
    if (!window.DeviceOrientationEvent) toast('此设备不支持方向传感器');
  }
  window.addEventListener('deviceorientation', onOrient, true);
  window.addEventListener('deviceorientationabsolute', onOrient, true);
  function renderMeasure() {
    if ($('tiltBeta')) $('tiltBeta').textContent = (beta || 0).toFixed(1) + '°';
    if ($('tiltGamma')) $('tiltGamma').textContent = (gamma || 0).toFixed(1) + '°';
    var bubble = $('bubble');
    if (bubble) {
      var x = 50 + clamp((gamma || 0) / 45, -1, 1) * 42;
      var y = 50 + clamp((beta || 0) / 45, -1, 1) * 42;
      bubble.style.left = x + '%'; bubble.style.top = y + '%';
    }
    var dist = parseFloat($('heightDist') && $('heightDist').value);
    var angle = parseFloat($('heightAngle') && $('heightAngle').value);
    var eye = parseFloat($('heightEye') && $('heightEye').value) || 0;
    if (!isNaN(dist) && !isNaN(angle) && $('heightOut')) {
      var h = dist * Math.tan(angle * D2R) + eye;
      $('heightOut').textContent = '高度：约 ' + h.toFixed(1) + ' m';
    }
  }
  ['heightDist', 'heightAngle', 'heightEye'].forEach(function (id) { if ($(id)) $(id).addEventListener('input', renderMeasure); });
  if ($('btnEnableOrientation')) $('btnEnableOrientation').addEventListener('click', enableOrientation);
  if ($('btnUseAngle')) $('btnUseAngle').addEventListener('click', function () {
    if ($('heightAngle')) { $('heightAngle').value = Math.abs(beta || 0).toFixed(0); renderMeasure(); }
  });

  /* ---------------- 金属探测（原生磁力计） ---------------- */
  function updateMetal() {
    if (!B || typeof B.magnetometer !== 'function') {
      if ($('metalChip')) $('metalChip').textContent = '不可用';
      if ($('metalValue')) $('metalValue').textContent = '当前环境没有原生磁力计桥';
      return;
    }
    try {
      var m = JSON.parse(B.magnetometer() || '{}');
      if (!m.has) { if ($('metalChip')) $('metalChip').textContent = '无磁力计'; if ($('metalValue')) $('metalValue').textContent = '设备没有磁力计'; return; }
      var mag = Number(m.magnitude || 0);
      if ($('metalChip')) $('metalChip').textContent = '在线';
      if ($('metalValue')) {
        if (metalBaseline == null) $('metalValue').textContent = '磁场强度 ' + mag.toFixed(1) + ' µT · 先校准基线';
        else {
          var delta = mag - metalBaseline;
          $('metalValue').textContent = '磁场 ' + mag.toFixed(1) + ' µT · 相对基线 ' + (delta >= 0 ? '+' : '') + delta.toFixed(1) + ' µT';
        }
      }
      var bar = $('metalBar');
      if (bar) {
        var pct = metalBaseline == null ? 0 : clamp(Math.abs(mag - metalBaseline) / 50 * 100, 0, 100);
        bar.style.width = pct + '%';
        bar.style.background = pct > 60 ? 'var(--danger)' : (pct > 30 ? 'var(--warn)' : 'var(--accent)');
      }
    } catch (e) {
      if ($('metalChip')) $('metalChip').textContent = '读取失败';
    }
  }
  if ($('btnMetalCal')) $('btnMetalCal').addEventListener('click', function () {
    if (!B || typeof B.magnetometer !== 'function') { toast('没有原生磁力计'); return; }
    try {
      var m = JSON.parse(B.magnetometer() || '{}');
      if (!m.has) { toast('设备没有磁力计'); return; }
      metalBaseline = Number(m.magnitude || 0); DB.settings.metalBaseline = metalBaseline; save(); updateMetal(); toast('已校准基线');
    } catch (e) {}
  });
  if ($('btnMetalReset')) $('btnMetalReset').addEventListener('click', function () {
    metalBaseline = null; delete DB.settings.metalBaseline; save(); updateMetal();
  });

  /* ---------------- 二维码 ---------------- */
  function makeQr() {
    var text = ($('qrText') && $('qrText').value.trim()) || '';
    if (!text) { toast('先输入二维码内容'); return; }
    if (typeof qrcode !== 'function') { toast('二维码库未加载'); return; }
    try {
      var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
      var count = qr.getModuleCount(), cell = 8, margin = 4 * cell;
      var canvas = document.createElement('canvas');
      canvas.width = count * cell + margin * 2;
      canvas.height = count * cell + margin * 2;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000000';
      for (var r = 0; r < count; r++) {
        for (var c = 0; c < count; c++) {
          if (qr.isDark(r, c)) ctx.fillRect(margin + c * cell, margin + r * cell, cell, cell);
        }
      }
      qrDataUrl = canvas.toDataURL('image/png');
      if ($('qrBox')) $('qrBox').innerHTML = '<img src="' + qrDataUrl + '" alt="二维码">';
      if ($('btnQrSave')) $('btnQrSave').disabled = false;
      if ($('qrResult')) $('qrResult').textContent = '已生成，可保存或让另一台手机扫码';
    } catch (e) { toast('生成二维码失败：' + e.message); }
  }
  if ($('btnQrMake')) $('btnQrMake').addEventListener('click', makeQr);
  if ($('btnQrFill')) $('btnQrFill').addEventListener('click', function () {
    getPosition().then(function (pos) {
      if (!pos) { toast('还没有定位'); return; }
      if ($('qrText')) $('qrText').value = '坐标：' + fmtCoord(pos.lat, pos.lon) + '\n时间：' + fmtTime(Date.now());
      makeQr();
    });
  });
  if ($('btnQrSave')) $('btnQrSave').addEventListener('click', function () {
    if (!qrDataUrl) return;
    var name = 'fieldkit-qr-' + Date.now() + '.png';
    if (B && typeof B.saveFile === 'function') {
      toast(B.saveFile(name, 'image/png', qrDataUrl.split(',')[1]) || '已保存');
    } else {
      var a = document.createElement('a'); a.href = qrDataUrl; a.download = name; a.click();
    }
  });
  if ($('qrFile')) $('qrFile').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0]; if (!f) return;
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () {
      try {
        var max = 1000, scale = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        var ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, c.width, c.height);
        var data = ctx.getImageData(0, 0, c.width, c.height);
        var code = (typeof jsQR === 'function') ? jsQR(data.data, c.width, c.height) : null;
        if (code && code.data) { if ($('qrText')) $('qrText').value = code.data; if ($('qrResult')) $('qrResult').textContent = '扫描结果：' + code.data; }
        else { if ($('qrResult')) $('qrResult').textContent = '没有识别到二维码'; }
      } catch (e) { if ($('qrResult')) $('qrResult').textContent = '扫描失败'; }
      URL.revokeObjectURL(url);
    };
    img.onerror = function () { if ($('qrResult')) $('qrResult').textContent = '图片读取失败'; URL.revokeObjectURL(url); };
    img.src = url;
  });

  /* ---------------- 初始化 ---------------- */
  load();
  if ($('boilAlt') && lastPos && lastPos.alt != null && !$('boilAlt').value) $('boilAlt').value = Math.round(lastPos.alt);
  renderWaypoints(); renderNotes(); renderPacking(); renderMoon(); renderMeasure(); renderSolar(); renderBoil();
  updateGlobalStatus();
  setInterval(updateMetal, 400);
  setInterval(renderSolar, 3000);
  setInterval(renderMoon, 60000);
  window.__fkExtras = {
    DB: DB, load: load, save: save, renderAll: renderAll,
    moonPhase: moonPhase, solarPosition: solarPosition, haversine: haversine, bearing: bearing,
    setPos: function (lat, lon) { lastPos = { lat: lat, lon: lon, alt: 0, acc: 5, t: Date.now() }; updateGlobalStatus(); renderAll(); },
    addWaypoint: addWaypoint, getPosition: getPosition
  };

})();
