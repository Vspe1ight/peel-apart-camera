/* 抠图存贴纸 + 多种尺寸透明亚克力双面撕膜咕卡模块 + 检查更新 */
(function(){
  const GUKA_VERSION = '2026.12.28-5';
  const style = document.createElement('style');
  style.textContent = `
    .gkBtnRow{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;margin-top:8px}
    .gkEntry{display:block;width:100%;padding:12px;font-size:13px;letter-spacing:2px;margin-top:8px;background:linear-gradient(135deg,#fff,#f3f5f8);border:1px solid var(--line)}
    #gkModal,#cutModal{display:none;position:fixed;inset:0;z-index:16;background:rgba(238,239,241,.98);overflow-y:auto;padding:calc(var(--top) + 12px) 16px calc(28px + env(safe-area-inset-bottom))}
    #gkModal.on,#cutModal.on{display:block;animation:in .28s ease}
    .gkTop{max-width:420px;margin:0 auto 10px;display:flex;align-items:center;justify-content:space-between}
    .gkTop b{font:italic 400 19px Georgia,serif}
    .gkBody{max-width:420px;margin:0 auto}
    .cutBox{position:relative;width:100%;aspect-ratio:3/4;max-height:52vh;margin:0 auto;border-radius:18px;overflow:hidden;border:1px solid var(--line);background:repeating-conic-gradient(#e7e7e6 0 25%,#fff 0 50%) 0 0/16px 16px;touch-action:none}
    .cutBox canvas{width:100%;height:100%;display:block;object-fit:contain}
    #gkScene{perspective:1300px;-webkit-perspective:1300px;width:min(100%,310px);margin:4px auto;touch-action:none;cursor:grab;position:relative}
    #gkCardWrap{position:relative;width:100%;height:100%;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transition:transform .55s cubic-bezier(.25,.9,.3,1)}
    .gkFace{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
    .gkFace canvas{width:100%;height:100%;display:block}
    #gkBk{transform:rotateY(180deg) translateZ(1px)}
    #gkFt{transform:rotateY(0deg) translateZ(1px)}
    #gkFilmCanvas{position:absolute;inset:0;width:100%;height:100%;z-index:20;touch-action:none;cursor:grab}
    .gkBar{display:flex;align-items:center;justify-content:center;gap:8px;margin:8px 0}
    .gkBar span{font-size:11px;color:var(--sub);letter-spacing:1.5px}
    .gkTabs{display:flex;justify-content:center;gap:4px;margin:4px 0 10px}
    .gkTabs button{border:0;background:none;color:var(--sub);padding:7px 10px;font-size:12px}
    .gkTabs button.on{color:var(--ink);box-shadow:inset 0 -1.5px var(--ink);border-radius:0}
    .gkPanel{display:none}.gkPanel.on{display:block}
    .gkHint{font-size:11px;color:var(--sub);text-align:center;line-height:1.6;margin:6px 0}
    .gkSwatch{width:30px;height:30px;border-radius:50%;padding:0;border:1px solid rgba(0,0,0,.15)}
    .gkSwatch.on{outline:1.5px solid var(--ink);outline-offset:2px}
    .gkColorPick{width:30px;height:30px;border-radius:50%;padding:0;border:1px solid rgba(0,0,0,.15);overflow:hidden;cursor:pointer;position:relative;display:inline-flex;align-items:center;justify-content:center;background:conic-gradient(red,yellow,lime,aqua,blue,magenta,red)}
    .gkColorPick.on{outline:1.5px solid var(--ink);outline-offset:2px}
    .gkColorPick input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
    .gkMiniGrid{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:8px}
    .gkMiniItem{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:6px 4px;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer}
    .gkMiniItem img{width:38px;height:38px;object-fit:contain}
    .gkMiniItem span{font-size:10px;color:var(--ink);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .updBox{margin-top:10px;padding:10px 12px;border-radius:14px;background:var(--card);border:1px solid var(--line);font-size:12px;line-height:1.65;color:#444}
  `;
  document.head.appendChild(style);

  /* ---------- 挂入「检查更新」功能（针对桌面 PWA 缓存刷新慢） ---------- */
  const hdrTools = document.querySelector('.hdrTools');
  if (hdrTools && !$('checkUpdBtn')) {
    const uBtn = document.createElement('button');
    uBtn.id = 'checkUpdBtn';
    uBtn.className = 'hdrBtn';
    uBtn.textContent = '查更新';
    uBtn.onclick = () => checkUpdate(true);
    hdrTools.insertBefore(uBtn, hdrTools.firstChild);
  }

  const updModal = document.createElement('div');
  updModal.id = 'updModal';
  updModal.className = 'modal center';
  updModal.innerHTML = `
    <div class="dialog">
      <h3>check update.</h3>
      <span class="subtag" id="updSub">当前版本 ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''}</span>
      <div class="updBox" id="updMsg">正在连接服务器检查最新版本…</div>
      <div class="row" style="margin-top:14px;gap:8px;justify-content:center">
        <button id="updClose" style="flex:1">关闭</button>
        <button class="dark" id="updGo" style="flex:1.4">强制拉取最新</button>
      </div>
    </div>
  `;
  document.body.appendChild(updModal);
  $('updClose').onclick = () => updModal.classList.remove('on');

  function forceReloadLatest() {
    const ts = String(Date.now());
    try { localStorage.setItem('peel_guka_bust', ts); } catch (e) {}
    const url = location.pathname + '?_upd=' + ts + (location.hash || '');
    location.replace(url);
  }

  async function checkUpdate(manual) {
    if (manual) {
      $('updMsg').textContent = '正在检查远端最新版本（绕过桌面缓存）…';
      $('updGo').textContent = '强制拉取最新';
      $('updGo').onclick = forceReloadLatest;
      updModal.classList.add('on');
    }
    try {
      const ts = Date.now();
      const [resHtml, resGuka] = await Promise.all([
        fetch(location.pathname + '?_chk=' + ts, { cache: 'no-store' }),
        fetch('guka.js?_chk=' + ts, { cache: 'no-store' }).catch(() => null)
      ]);
      if (!resHtml.ok) throw new Error('HTTP ' + resHtml.status);
      const htmlText = await resHtml.text();
      const gukaText = resGuka && resGuka.ok ? await resGuka.text() : '';
      const mVer = htmlText.match(/const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
      const mGuka = gukaText.match(/const\s+GUKA_VERSION\s*=\s*['"]([^'"]+)['"]/);
      const remoteApp = mVer ? mVer[1] : '';
      const remoteGuka = mGuka ? mGuka[1] : '';
      const localApp = typeof APP_VERSION !== 'undefined' ? APP_VERSION : '';
      const hasNew = (remoteApp && remoteApp !== localApp) || (remoteGuka && remoteGuka !== GUKA_VERSION);

      if (hasNew) {
        $('updSub').textContent = `发现新版 · ${remoteApp || localApp}`;
        $('updMsg').innerHTML = `检测到新版本啦！<br>当前缓存：${localApp} (${GUKA_VERSION})<br>远端最新：<b>${remoteApp || localApp} (${remoteGuka || GUKA_VERSION})</b><br><small style="color:#888">点下方按钮立即绕过桌面缓存载入新版（本地相册和 API 设置不会丢失）</small>`;
        $('updGo').textContent = '立即更新';
        $('updGo').onclick = forceReloadLatest;
        updModal.classList.add('on');
      } else if (manual) {
        $('updSub').textContent = `当前版本 ${localApp}`;
        $('updMsg').innerHTML = `当前已是最新版本号（${localApp} · ${GUKA_VERSION}）。<br><small style="color:#888">如果刚才刚推过代码、桌面端还没刷新过来，也可以点右侧按钮强制清缓存重载。</small>`;
        $('updGo').textContent = '仍强制刷新';
        $('updGo').onclick = forceReloadLatest;
      }
    } catch (e) {
      if (manual) {
        $('updMsg').textContent = '检查失败：' + (e && e.message || '网络异常') + '。你也可以直接点右侧尝试强制刷新。';
      }
    }
  }
  setTimeout(() => checkUpdate(false), 1800);

  /* ---------- 挂入页面入口 ---------- */
  const pickBtn = $('pickPhoto');
  if (pickBtn && !$('openGukaHome')) {
    const b = document.createElement('button');
    b.id = 'openGukaHome';
    b.className = 'gkEntry';
    b.textContent = '✦ 透明亚克力咕卡台';
    b.onclick = () => openGuka(null);
    pickBtn.insertAdjacentElement('afterend', b);
  }

  const pMore = $('pMore');
  if (pMore && !$('cutCurBtn')) {
    const r = document.createElement('div');
    r.className = 'row';
    r.innerHTML = '<button id="cutCurBtn">✂ 抠图存贴纸</button><button id="gukaCurBtn">✦ 拿去咕卡</button>';
    pMore.appendChild(r);
    $('cutCurBtn').onclick = () => cur && openCutout(cur.img);
    $('gukaCurBtn').onclick = () => cur && openGuka(cur);
  }

  const addStkBtn = $('addStk');
  if (addStkBtn && !$('cutFromStk')) {
    const b = document.createElement('button');
    b.id = 'cutFromStk';
    b.textContent = '✂ 抠图做贴纸';
    b.onclick = () => openCutout(cur ? cur.img : null);
    addStkBtn.parentElement.appendChild(b);
  }

  /* ---------- 构建弹窗 DOM ---------- */
  const cutModal = document.createElement('div');
  cutModal.id = 'cutModal';
  cutModal.innerHTML = `
    <div class="gkTop">
      <button id="cutClose">返回</button>
      <b>cutout sticker.</b>
      <button class="dark" id="cutSave">存进贴纸库</button>
    </div>
    <div class="gkBody">
      <div class="cutBox"><canvas id="cutCanvas"></canvas></div>
      <div class="gkHint" id="cutTip">点照片背景自动去底，再用橡皮/恢复笔微调</div>
      <div class="gkBtnRow">
        <button id="cutToolPick" class="chip on">点选去底</button>
        <button id="cutToolErase" class="chip">橡皮擦</button>
        <button id="cutToolKeep" class="chip">恢复笔</button>
        <button id="cutToolGlobal" class="chip">连通去底</button>
      </div>
      <div class="slider" style="margin-top:8px">容差<input type="range" id="cutTol" min="6" max="110" value="34"></div>
      <div class="slider">画笔<input type="range" id="cutBrush" min="8" max="64" value="26"></div>
      <div class="gkBtnRow">
        <button id="cutPickFile">换一张图抠</button>
        <button id="cutUndo">撤销一步</button>
        <button id="cutReset">还原原图</button>
        <button class="dark" id="cutSaveUse" style="display:none">存并贴到当前</button>
      </div>
      <input type="file" id="cutFile" accept="image/*" hidden>
      <div class="label" style="margin-top:12px">STICKER NAME · 贴纸名称</div>
      <input class="field" id="cutName" maxlength="12" placeholder="例如：他、比心合影、小狗">
    </div>
  `;
  document.body.appendChild(cutModal);

  const gkModal = document.createElement('div');
  gkModal.id = 'gkModal';
  gkModal.innerHTML = `
    <div class="gkTop">
      <button id="gkClose">关闭</button>
      <b>acrylic guka.</b>
      <button id="gkFlipBtn">↻ 翻面</button>
    </div>
    <div class="gkBody">
      <div id="gkScene">
        <div id="gkCardWrap">
          <div class="gkFace" id="gkFt"><canvas></canvas></div>
          <div class="gkFace" id="gkBk"><canvas></canvas></div>
        </div>
        <canvas id="gkFilmCanvas"></canvas>
      </div>
      <div class="gkBar"><span id="gkStatus"></span></div>
      <div class="gkTabs" id="gkTabs">
        <button data-p="gkPBase" class="on">背卡尺寸</button>
        <button data-p="gkPStick">贴纸装饰</button>
        <button data-p="gkPText">写字</button>
        <button data-p="gkPSave">导出</button>
      </div>
      <div class="gkPanel on" id="gkPBase">
        <div class="gkBtnRow" id="gkSizes"></div>
        <div class="gkBtnRow" id="gkTints" style="margin-top:8px"></div>
        <div class="gkBtnRow" style="margin-top:8px">
          <button id="gkUsePhoto">放照片到底层</button>
          <button id="gkClearPhoto">纯透明无底图</button>
          <button id="gkRePeel">重新盖膜</button>
        </div>
        <input type="file" id="gkPhotoFile" accept="image/*" hidden>
        <div id="gkPhotoCtrl" style="display:none;margin-top:6px">
          <div class="slider">底图缩放<input type="range" id="gkPz" min="40" max="220" value="100"></div>
          <div class="slider">左右移动<input type="range" id="gkPx" min="-80" max="80" value="0"></div>
          <div class="slider">上下移动<input type="range" id="gkPy" min="-80" max="80" value="0"></div>
        </div>
      </div>
      <div class="gkPanel" id="gkPStick">
        <div class="gkBtnRow">
          <button class="dark" id="gkUploadStk">＋ 传透明图贴上</button>
          <button id="gkOpenCut">✂ 抠图做贴纸</button>
        </div>
        <input type="file" id="gkStkFile" accept="image/*" hidden>
        <div class="label" style="margin-top:12px">PRESET STICKERS · 点一下贴到当前面</div>
        <div class="gkMiniGrid" id="gkPresetGrid"></div>
      </div>
      <div class="gkPanel" id="gkPText">
        <div class="gkBtnRow">
          <button class="dark" id="gkAddText">Aa 写字贴到当前面</button>
        </div>
        <textarea id="gkTextVal" rows="2" maxlength="60" placeholder="写一句话贴到亚克力卡面上，支持换行"></textarea>
        <div class="gkBtnRow" id="gkTextColor"></div>
      </div>
      <div class="gkPanel" id="gkPSave">
        <div class="gkBtnRow">
          <button id="gkSaveFront">存正面透明图</button>
          <button id="gkSaveBack">存背面透明图</button>
          <button class="dark" id="gkSaveShow">存双面展示图</button>
        </div>
      </div>
      <div id="gkItemEdit" style="display:none;margin-top:10px;border-top:1px solid var(--line);padding-top:8px">
        <div class="gkBtnRow" id="gkItemList"></div>
        <div id="gkSelCtrl" style="display:none;margin-top:6px">
          <div class="slider">大小<input type="range" id="gkRs" min="15" max="240"></div>
          <div class="slider">旋转<input type="range" id="gkRr" min="-180" max="180"></div>
          <div class="gkBtnRow">
            <button id="gkFlipItem">移到另一面</button>
            <button id="gkDelItem">撕掉这个</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(gkModal);

  /* =========================================================
     模块一：成图自动/手动抠图成透明底并存进预设贴纸库
     ========================================================= */
  let cutImg = null, cutBaseData = null, cutCurData = null, cutHistory = [];
  let cutMode = 'pick', cutFlood = true, cutTol = 34, cutBrush = 26, cutLastSeed = null, cutDrawing = false;
  const cutCanvas = $('cutCanvas'), cutCtx = cutCanvas.getContext('2d');

  async function loadCutSource(src) {
    const img = await load(src);
    const k = Math.min(1, 720 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    cutCanvas.width = w; cutCanvas.height = h;
    cutCtx.clearRect(0, 0, w, h);
    cutCtx.drawImage(img, 0, 0, w, h);
    cutBaseData = cutCtx.getImageData(0, 0, w, h);
    cutCurData = new ImageData(new Uint8ClampedArray(cutBaseData.data), w, h);
    cutHistory = [];
    cutLastSeed = null;
    cutImg = img;
  }

  function pushCutHistory() {
    if (!cutCurData) return;
    cutHistory.push(new Uint8ClampedArray(cutCurData.data));
    if (cutHistory.length > 15) cutHistory.shift();
  }

  function renderCut() {
    if (cutCurData) cutCtx.putImageData(cutCurData, 0, 0);
  }

  function applyColorCut(sx, sy) {
    if (!cutBaseData) return;
    pushCutHistory();
    const w = cutBaseData.width, h = cutBaseData.height;
    const src = cutBaseData.data, dst = cutCurData.data;
    const idx0 = (sy * w + sx) * 4;
    const r0 = src[idx0], g0 = src[idx0 + 1], b0 = src[idx0 + 2];
    const tolSq = cutTol * cutTol * 3;
    const softSq = (cutTol + 14) * (cutTol + 14) * 3;
    const match = i => {
      const dr = src[i] - r0, dg = src[i + 1] - g0, db = src[i + 2] - b0;
      return dr * dr + dg * dg + db * db;
    };
    if (cutFlood) {
      const vis = new Uint8Array(w * h);
      const q = new Int32Array(w * h);
      let head = 0, tail = 0;
      const start = sy * w + sx;
      q[tail++] = start; vis[start] = 1;
      while (head < tail) {
        const p = q[head++], i = p * 4;
        const d2 = match(i);
        if (d2 <= tolSq) {
          dst[i + 3] = 0;
          const x = p % w, y = (p / w) | 0;
          const pushN = np => { if (!vis[np]) { vis[np] = 1; q[tail++] = np; } };
          if (x > 0) pushN(p - 1);
          if (x < w - 1) pushN(p + 1);
          if (y > 0) pushN(p - w);
          if (y < h - 1) pushN(p + w);
        } else if (d2 < softSq) {
          const a = Math.round(255 * (d2 - tolSq) / (softSq - tolSq));
          dst[i + 3] = Math.min(dst[i + 3], a);
        }
      }
    } else {
      for (let p = 0; p < w * h; p++) {
        const i = p * 4, d2 = match(i);
        if (d2 <= tolSq) dst[i + 3] = 0;
        else if (d2 < softSq) dst[i + 3] = Math.min(dst[i + 3], Math.round(255 * (d2 - tolSq) / (softSq - tolSq)));
      }
    }
    renderCut();
  }

  function brushCut(cx, cy, erase) {
    if (!cutCurData || !cutBaseData) return;
    const w = cutCurData.width, h = cutCurData.height;
    const dst = cutCurData.data, src = cutBaseData.data;
    const r = cutBrush, r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) {
          const i = (y * w + x) * 4;
          if (erase) dst[i + 3] = 0;
          else { dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = src[i + 3]; }
        }
      }
    }
    renderCut();
  }

  function cutPoint(e) {
    const rect = cutCanvas.getBoundingClientRect();
    const cw = cutCanvas.width, ch = cutCanvas.height;
    const scale = Math.min(rect.width / cw, rect.height / ch);
    const dw = cw * scale, dh = ch * scale;
    const ox = rect.left + (rect.width - dw) / 2, oy = rect.top + (rect.height - dh) / 2;
    return {
      x: Math.max(0, Math.min(cw - 1, Math.round((e.clientX - ox) / scale))),
      y: Math.max(0, Math.min(ch - 1, Math.round((e.clientY - oy) / scale)))
    };
  }

  cutCanvas.onpointerdown = e => {
    if (!cutCurData) return;
    cutCanvas.setPointerCapture(e.pointerId);
    const p = cutPoint(e);
    if (cutMode === 'pick') {
      cutLastSeed = p;
      applyColorCut(p.x, p.y);
      SFX.pop();
    } else {
      pushCutHistory();
      cutDrawing = true;
      brushCut(p.x, p.y, cutMode === 'erase');
    }
  };
  cutCanvas.onpointermove = e => {
    if (!cutDrawing || cutMode === 'pick') return;
    const p = cutPoint(e);
    brushCut(p.x, p.y, cutMode === 'erase');
  };
  cutCanvas.onpointerup = cutCanvas.onpointercancel = () => { cutDrawing = false; };

  function syncCutTools() {
    $('cutToolPick').classList.toggle('on', cutMode === 'pick');
    $('cutToolErase').classList.toggle('on', cutMode === 'erase');
    $('cutToolKeep').classList.toggle('on', cutMode === 'keep');
    $('cutToolGlobal').textContent = cutFlood ? '连通去底' : '全图去底';
    $('cutToolGlobal').classList.toggle('on', !cutFlood);
    $('cutTip').textContent = cutMode === 'pick'
      ? '点想去掉的背景区域（可连续点多个角落），调容差可控制范围'
      : cutMode === 'erase' ? '用手指涂抹擦除多余边缘' : '用手指涂抹恢复误删部位';
  }

  $('cutToolPick').onclick = () => { cutMode = 'pick'; syncCutTools(); };
  $('cutToolErase').onclick = () => { cutMode = 'erase'; syncCutTools(); };
  $('cutToolKeep').onclick = () => { cutMode = 'keep'; syncCutTools(); };
  $('cutToolGlobal').onclick = () => { cutFlood = !cutFlood; syncCutTools(); if (cutLastSeed) applyColorCut(cutLastSeed.x, cutLastSeed.y); };
  $('cutTol').oninput = e => { cutTol = +e.target.value; };
  $('cutTol').onchange = () => { if (cutMode === 'pick' && cutLastSeed) { cutCurData = new ImageData(new Uint8ClampedArray(cutBaseData.data), cutBaseData.width, cutBaseData.height); applyColorCut(cutLastSeed.x, cutLastSeed.y); } };
  $('cutBrush').oninput = e => { cutBrush = +e.target.value; };
  $('cutUndo').onclick = () => {
    if (!cutHistory.length) return toast('没有可撤的步骤');
    cutCurData.data.set(cutHistory.pop());
    renderCut();
  };
  $('cutReset').onclick = () => {
    if (!cutBaseData) return;
    pushCutHistory();
    cutCurData = new ImageData(new Uint8ClampedArray(cutBaseData.data), cutBaseData.width, cutBaseData.height);
    cutLastSeed = null;
    renderCut();
    toast('已还原');
  };
  $('cutPickFile').onclick = () => $('cutFile').click();
  $('cutFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => loadCutSource(rd.result).catch(() => toast('图读不了'));
    rd.readAsDataURL(f);
  };
  $('cutClose').onclick = () => cutModal.classList.remove('on');

  function exportTrimmedCutout() {
    const w = cutCurData.width, h = cutCurData.height, d = cutCurData.data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 10) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < x0 || y1 < y0) return null;
    const pad = 6;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const tw = x1 - x0 + 1, th = y1 - y0 + 1;
    const k = Math.min(1, 480 / Math.max(tw, th));
    const out = mk(Math.max(1, Math.round(tw * k)), Math.max(1, Math.round(th * k)));
    const tmp = mk(tw, th);
    tmp.getContext('2d').putImageData(cutCurData, -x0, -y0);
    out.getContext('2d').drawImage(tmp, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  async function saveCutout(applyNow) {
    const src = exportTrimmedCutout();
    if (!src) return toast('画面全透明了，先点还原');
    const name = ($('cutName').value.trim() || ('抠图' + (presets.length + 1))).slice(0, 12);
    const p = { id: Date.now(), name, src, createdAt: Date.now() };
    await loadStk(src);
    await putStk(p);
    presets.push(p);
    if (typeof renderPresetLib === 'function') renderPresetLib();
    if (gkModal.classList.contains('on')) renderGkPresets();
    cutModal.classList.remove('on');
    SFX.ready();
    if (applyNow && cur && !(cur.sealed || cur.card)) {
      await stickFromPreset(p);
      toast('已存进贴纸库并贴到相纸');
    } else if (applyNow && gkModal.classList.contains('on')) {
      addGkSticker(p);
      toast('已存进贴纸库并贴到亚克力卡');
    } else {
      toast('已存进贴纸预设库：' + name);
    }
  }
  $('cutSave').onclick = () => saveCutout(false);
  $('cutSaveUse').onclick = () => saveCutout(true);

  window.openCutout = async function (src) {
    cutModal.classList.add('on');
    $('cutName').value = '';
    $('cutSaveUse').style.display = (cur && !(cur.sealed || cur.card)) || gkModal.classList.contains('on') ? '' : 'none';
    cutMode = 'pick'; cutFlood = true; syncCutTools();
    if (src) await loadCutSource(src);
    else $('cutFile').click();
  };

  /* =========================================================
     模块二：多种尺寸透明亚克力背卡 + 双面撕膜 + 咕卡台
     ========================================================= */
  const GK_SIZES = {
    rect: { n: '标准小卡', w: 660, h: 1020, r: 36, hole: true },
    polaroid: { n: '拍立得宽卡', w: 760, h: 954, r: 34, hole: true },
    square: { n: '方形卡', w: 800, h: 800, r: 36, hole: true },
    strip: { n: '迷你四格条', w: 420, h: 1080, r: 32, hole: true }
  };
  const GK_TINTS = [
    { id: 'clear', n: '冰透', fill: 'rgba(235,244,252,0.22)', edge: 'rgba(170,192,216,0.72)', color: '#eef6fc' },
    { id: 'pink', n: '粉透', fill: 'rgba(255,212,226,0.28)', edge: 'rgba(218,162,182,0.75)', color: '#fde4ec' },
    { id: 'blue', n: '蓝透', fill: 'rgba(196,225,255,0.28)', edge: 'rgba(146,184,225,0.75)', color: '#dfeeff' },
    { id: 'lilac', n: '紫透', fill: 'rgba(224,208,255,0.28)', edge: 'rgba(175,156,220,0.75)', color: '#efe5ff' },
    { id: 'glitter', n: '细闪透', fill: 'rgba(242,246,252,0.26)', edge: 'rgba(182,194,214,0.82)', color: '#f8fbff', glitter: true }
  ];

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  let gk = null, gkPhotoImg = null, gkRy = 0, gkSel = null;
  const gkFt = $('gkFt').firstElementChild, gkBk = $('gkBk').firstElementChild, gkFilm = $('gkFilmCanvas');
  const gkFG = gkFilm.getContext('2d');
  const gkSide = () => Math.abs(Math.round(gkRy / 180)) % 2 === 1 ? 'b' : 'f';

  function roundClip(x, w, h, r, pad = 10) {
    rr_(x, pad, pad, w - pad * 2, h - pad * 2, r);
  }

  function getGkTintStyle() {
    if (gk.tint === 'custom' && gk.customTint) {
      const { r, g, b } = hexToRgb(gk.customTint);
      return {
        fill: `rgba(${r},${g},${b},0.28)`,
        edge: `rgba(${r},${g},${b},0.75)`,
        glitter: false
      };
    }
    return GK_TINTS.find(t => t.id === gk.tint) || GK_TINTS[0];
  }

  function drawAcrylicFace(cvs, side) {
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    const T = getGkTintStyle();
    cvs.width = S.w; cvs.height = S.h;
    const x = cvs.getContext('2d');
    x.clearRect(0, 0, S.w, S.h);

    x.save();
    roundClip(x, S.w, S.h, S.r, 12);
    x.fillStyle = T.fill;
    x.fill();
    x.clip();

    if (T.glitter) {
      const r = rnd(side === 'f' ? 901 : 902);
      for (let i = 0; i < 160; i++) {
        const gx = r() * S.w, gy = r() * S.h, rad = 1 + r() * 2.4;
        x.fillStyle = r() < .5 ? 'rgba(255,255,255,0.75)' : 'rgba(215,232,255,0.55)';
        x.beginPath(); x.arc(gx, gy, rad, 0, Math.PI * 2); x.fill();
      }
    }

    if (gkPhotoImg) {
      const iw = S.w - 76, ih = S.h - 110, ix = 38, iy = 66;
      x.save();
      rr_(x, ix, iy, iw, ih, Math.max(14, S.r - 14));
      x.clip();
      const z = (gk.pz || 100) / 100;
      const k = Math.max(iw / gkPhotoImg.width, ih / gkPhotoImg.height) * z;
      const dw = gkPhotoImg.width * k, dh = gkPhotoImg.height * k;
      const dx = ix + (iw - dw) / 2 + (gk.px || 0) / 100 * iw;
      const dy = iy + (ih - dh) * .25 + (gk.py || 0) / 100 * ih;
      if (side === 'b') {
        x.globalAlpha = 0.24;
        x.translate(S.w, 0); x.scale(-1, 1);
      }
      x.drawImage(gkPhotoImg, dx, dy, dw, dh);
      x.restore();
    }

    const gl = x.createLinearGradient(0, 0, S.w, S.h * 0.75);
    gl.addColorStop(0, 'rgba(255,255,255,0.34)');
    gl.addColorStop(0.24, 'rgba(255,255,255,0.04)');
    gl.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    gl.addColorStop(0.62, 'rgba(255,255,255,0)');
    gl.addColorStop(1, 'rgba(255,255,255,0.12)');
    x.fillStyle = gl;
    x.fillRect(0, 0, S.w, S.h);
    x.restore();

    x.save();
    roundClip(x, S.w, S.h, S.r, 12);
    x.clip();
    (gk.items || []).filter(i => i.side === side).forEach(it => drawItem(x, it));
    x.restore();

    x.save();
    roundClip(x, S.w, S.h, S.r, 12);
    x.lineWidth = 6; x.strokeStyle = T.edge; x.stroke();
    rr_(x, 16, 16, S.w - 32, S.h - 32, Math.max(8, S.r - 4));
    x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,0.82)'; x.stroke();
    x.restore();

    if (S.hole) {
      const hx = S.w / 2, hy = 38;
      x.save();
      x.globalCompositeOperation = 'destination-out';
      x.beginPath(); x.arc(hx, hy, 12, 0, Math.PI * 2); x.fill();
      x.restore();
      x.save();
      x.beginPath(); x.arc(hx, hy, 13, 0, Math.PI * 2);
      x.lineWidth = 3; x.strokeStyle = T.edge; x.stroke();
      x.beginPath(); x.arc(hx, hy, 11, 0, Math.PI * 2);
      x.lineWidth = 1.5; x.strokeStyle = 'rgba(255,255,255,0.9)'; x.stroke();
      x.restore();
    }
  }

  function makeGkFilmSheet(w, h, r, label) {
    const c = mk(w, h), x = c.getContext('2d');
    roundClip(x, w, h, r, 12);
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(182,208,238,0.68)');
    g.addColorStop(0.5, 'rgba(222,235,248,0.74)');
    g.addColorStop(1, 'rgba(176,202,232,0.68)');
    x.fillStyle = g; x.fill();
    x.lineWidth = 3; x.strokeStyle = 'rgba(116,144,186,0.78)'; x.stroke();
    x.fillStyle = '#475975'; x.textAlign = 'center';
    x.font = '600 22px sans-serif'; x.fillText(label, w / 2, h * 0.46);
    x.font = '18px sans-serif'; x.fillText('从右下角往上撕掉这面保护膜', w / 2, h * 0.52);
    x.beginPath(); x.moveTo(w - 18, h - 98); x.lineTo(w - 18, h - 18); x.lineTo(w - 98, h - 18); x.closePath();
    x.fillStyle = 'rgba(255,255,255,0.88)'; x.fill();
    return c;
  }

  function drawGkFilm(p) {
    const side = gkSide();
    const peeled = side === 'f' ? gk.peeledF : gk.peeledB;
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    gkFilm.width = S.w; gkFilm.height = S.h;
    if (peeled) {
      gkFilm.style.display = 'none';
      gkFilm.style.pointerEvents = 'none';
      return;
    }
    gkFilm.style.display = 'block';
    gkFilm.style.pointerEvents = 'auto';
    const sheet = makeGkFilmSheet(S.w, S.h, S.r, side === 'f' ? 'PROTECTIVE FILM · 正面保护膜' : 'PROTECTIVE FILM · 背面保护膜');
    gkFG.clearRect(0, 0, S.w, S.h);
    const C_ = { x: S.w, y: S.h }, ptNow = p || C_;
    const dx = C_.x - ptNow.x, dy = C_.y - ptNow.y, len = Math.hypot(dx, dy);
    if (len < 3) { gkFG.drawImage(sheet, 0, 0); return; }
    const nx = dx / len, ny = dy / len, mx = (C_.x + ptNow.x) / 2, my = (C_.y + ptNow.y) / 2;
    const sideFn = q => (q.x - mx) * nx + (q.y - my) * ny;
    const rect = [{ x: 0, y: 0 }, { x: S.w, y: 0 }, { x: S.w, y: S.h }, { x: 0, y: S.h }];
    const keep = clip(rect, q => -sideFn(q)), gone = clip(rect, sideFn);
    const trace = a => { gkFG.beginPath(); a.forEach((q, i) => i ? gkFG.lineTo(q.x, q.y) : gkFG.moveTo(q.x, q.y)); gkFG.closePath(); };
    if (keep.length) { gkFG.save(); trace(keep); gkFG.clip(); gkFG.drawImage(sheet, 0, 0); gkFG.restore(); }
    if (!gone.length) return;
    const flap = gone.map(q => { const k = 2 * sideFn(q); return { x: q.x - k * nx, y: q.y - k * ny }; });
    gkFG.save(); gkFG.shadowColor = 'rgba(0,0,0,0.22)'; gkFG.shadowBlur = 22; trace(flap);
    const g = gkFG.createLinearGradient(mx, my, mx - nx * 160, my - ny * 160);
    g.addColorStop(0, 'rgba(155,178,210,0.75)'); g.addColorStop(.3, 'rgba(255,255,255,0.88)'); g.addColorStop(1, 'rgba(210,225,244,0.6)');
    gkFG.fillStyle = g; gkFG.fill(); gkFG.restore();
  }

  function redrawGk() {
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    const scene = $('gkScene');
    const wrap = $('gkCardWrap');
    scene.style.aspectRatio = `${S.w}/${S.h}`;
    scene.style.width = S.w < 500 ? '205px' : 'min(100%, 310px)';
    wrap.style.transform = `rotateY(${gkRy}deg)`;
    const back = gkSide() === 'b';
    $('gkFt').style.visibility = back ? 'hidden' : 'visible';
    $('gkBk').style.visibility = back ? 'visible' : 'hidden';
    drawAcrylicFace(gkFt, 'f');
    drawAcrylicFace(gkBk, 'b');
    drawGkFilm();
    syncGkStatus();
  }

  function syncGkStatus() {
    const side = gkSide();
    const curPeeled = side === 'f' ? gk.peeledF : gk.peeledB;
    if (!curPeeled) {
      $('gkStatus').textContent = `当前：${side === 'f' ? '正面' : '背面'} · 请从右下角撕掉保护膜`;
    } else if (!gk.peeledF || !gk.peeledB) {
      $('gkStatus').textContent = `这面撕好啦 · 点右上「↻ 翻面」去撕${gk.peeledF ? '背面' : '正面'}保护膜`;
    } else {
      $('gkStatus').textContent = `正反双面膜都撕净啦 · 正在咕${side === 'f' ? '正面' : '背面'}（可单指拖贴纸）`;
    }
  }

  /* 撕膜交互（脱离 3D 容器，正反面右下角坐标始终准确无遮挡） */
  let gkFid = null, gkPeelPt = null;
  gkFilm.onpointerdown = e => {
    e.preventDefault();
    e.stopPropagation();
    const side = gkSide();
    if ((side === 'f' && gk.peeledF) || (side === 'b' && gk.peeledB)) return;
    unlockAC();
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    const p = pt(e, gkFilm, S.w, S.h);
    if (p.x < S.w * 0.35 || p.y < S.h * 0.45) return toast('从右下角白角那里开始往上撕');
    gkFid = e.pointerId;
    try { gkFilm.setPointerCapture(gkFid); } catch (err) {}
    gkPeelPt = p;
  };
  gkFilm.onpointermove = e => {
    if (e.pointerId !== gkFid) return;
    e.preventDefault();
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    gkPeelPt = pt(e, gkFilm, S.w, S.h);
    drawGkFilm(gkPeelPt);
    every('gkfilm', 60, () => hiss(.07, .35, 3400 + Math.random() * 2400));
  };
  gkFilm.onpointerup = gkFilm.onpointercancel = e => {
    if (e.pointerId !== gkFid) return; gkFid = null;
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    if (!gkPeelPt || Math.hypot(S.w - gkPeelPt.x, S.h - gkPeelPt.y) < Math.min(S.w, S.h) * 0.42) {
      drawGkFilm(); SFX.page(); return;
    }
    const side = gkSide(), from = gkPeelPt, t0 = performance.now();
    SFX.peel(); buzz(30);
    const animF = now => {
      const k = Math.min(1, (now - t0) / 420);
      drawGkFilm({ x: from.x + (-S.w - from.x) * k, y: from.y + (-S.h - from.y) * k });
      if (k < 1) return requestAnimationFrame(animF);
      if (side === 'f') gk.peeledF = true; else gk.peeledB = true;
      redrawGk();
      if (gk.peeledF && gk.peeledB) SFX.ready();
    };
    requestAnimationFrame(animF);
  };

  /* 卡面上拖动贴纸与双指缩放旋转 */
  const gkScene = $('gkScene'), gkTouches = new Map();
  let gkMove = null, gkPinch = null;
  const gkSpot = e => {
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    return pt(e, gkScene, S.w, S.h);
  };
  const gkHit = (i, p) => {
    const a = -(i.r || 0) * Math.PI / 180, dx = p.x - i.x, dy = p.y - i.y;
    return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < Math.max(36, i.w * i.s / 2) &&
           Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < Math.max(36, i.h * i.s / 2);
  };
  const gkTwo = () => {
    const [a, b] = [...gkTouches.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
  };

  gkScene.onpointerdown = e => {
    const side = gkSide();
    if (!(side === 'f' ? gk.peeledF : gk.peeledB)) return;
    gkScene.setPointerCapture(e.pointerId);
    gkTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gkTouches.size === 2 && gkSel) {
      const t = gkTwo(); gkPinch = { d: t.d, a: t.a, s: gkSel.s, r: gkSel.r || 0 }; gkMove = null; return;
    }
    const p = gkSpot(e);
    const it = [...gk.items].reverse().find(i => i.side === side && gkHit(i, p));
    if (it) { gkSel = it; gkMove = { dx: it.x - p.x, dy: it.y - p.y }; SFX.pop(); syncGkItems(); }
  };
  gkScene.onpointermove = e => {
    if (gkTouches.has(e.pointerId)) gkTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gkPinch && gkTouches.size === 2 && gkSel) {
      const t = gkTwo();
      gkSel.s = Math.max(.15, Math.min(2.4, gkPinch.s * t.d / gkPinch.d));
      gkSel.r = ((gkPinch.r + t.a - gkPinch.a + 180) % 360 + 360) % 360 - 180;
      $('gkRs').value = gkSel.s * 100; $('gkRr').value = gkSel.r;
      drawAcrylicFace(gkSide() === 'b' ? gkBk : gkFt, gkSide());
      return;
    }
    if (gkMove && gkSel) {
      const S = GK_SIZES[gk.size] || GK_SIZES.rect, p = gkSpot(e);
      gkSel.x = Math.max(20, Math.min(S.w - 20, p.x + gkMove.dx));
      gkSel.y = Math.max(20, Math.min(S.h - 20, p.y + gkMove.dy));
      drawAcrylicFace(gkSide() === 'b' ? gkBk : gkFt, gkSide());
    }
  };
  gkScene.onpointerup = gkScene.onpointercancel = e => {
    gkTouches.delete(e.pointerId);
    if (!gkTouches.size) { gkPinch = null; gkMove = null; }
  };

  function syncGkBaseControls() {
    chips('gkSizes', Object.keys(GK_SIZES).map(k => [k, GK_SIZES[k].n]), gk.size, k => {
      gk.size = k; gkSel = null; SFX.page(); redrawGk(); syncGkBaseControls(); syncGkItems();
    });
    const tb = $('gkTints'); tb.innerHTML = '';
    GK_TINTS.forEach(t => {
      const b = document.createElement('button');
      b.className = 'gkSwatch' + (gk.tint === t.id ? ' on' : '');
      b.style.background = t.color; b.title = t.n;
      b.onclick = () => { gk.tint = t.id; SFX.tick(); redrawGk(); syncGkBaseControls(); };
      tb.appendChild(b);
    });
    const cp = document.createElement('label');
    cp.className = 'gkColorPick' + (gk.tint === 'custom' ? ' on' : '');
    cp.title = '自定义亚克力底色';
    if (gk.tint === 'custom' && gk.customTint) cp.style.background = gk.customTint;
    const ci = document.createElement('input');
    ci.type = 'color';
    ci.value = gk.customTint || '#ffd4e2';
    ci.oninput = e => {
      gk.tint = 'custom';
      gk.customTint = e.target.value;
      cp.style.background = e.target.value;
      [...tb.children].forEach(x => x.classList.remove('on'));
      cp.classList.add('on');
      redrawGk();
    };
    cp.appendChild(ci);
    tb.appendChild(cp);

    $('gkPhotoCtrl').style.display = gkPhotoImg ? '' : 'none';
    $('gkPz').value = gk.pz || 100; $('gkPx').value = gk.px || 0; $('gkPy').value = gk.py || 0;
  }

  function renderGkPresets() {
    const box = $('gkPresetGrid'); box.innerHTML = '';
    if (!presets.length) {
      box.innerHTML = '<div class="gkHint" style="grid-column:1/-1">贴纸库空着，可点上方「抠图做贴纸」或上传</div>';
      return;
    }
    presets.forEach(p => {
      const d = document.createElement('div'); d.className = 'gkMiniItem';
      d.innerHTML = `<img src="${p.src}"><span>${p.name || '贴纸'}</span>`;
      d.onclick = () => addGkSticker(p);
      box.appendChild(d);
    });
  }

  async function addGkSticker(p) {
    const side = gkSide();
    if (!(side === 'f' ? gk.peeledF : gk.peeledB)) return toast('先撕掉这面保护膜再贴哦');
    await loadStk(p.src);
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    const it = { src: p.src, name: p.name, r: 0, side };
    measure(it);
    it.s = Math.min(0.85, (S.w * 0.42) / it.w);
    const n = gk.items.filter(x => x.side === side).length;
    it.x = S.w * (0.35 + (n % 3) * 0.15);
    it.y = S.h * (0.28 + ((n / 3 | 0) % 3) * 0.2);
    gk.items.push(it); gkSel = it;
    SFX.pop(); redrawGk(); syncGkItems();
  }

  function syncGkItems() {
    const box = $('gkItemList'); box.innerHTML = '';
    $('gkItemEdit').style.display = gk.items.length ? '' : 'none';
    if (!gk.items.includes(gkSel)) gkSel = null;
    gk.items.forEach((it, idx) => {
      const b = document.createElement('button');
      b.className = 'chip' + (it === gkSel ? ' on' : '');
      b.textContent = `${idx + 1}.${it.side === 'f' ? '正' : '背'} ${it.src ? (it.name || '贴纸') : (it.text || '').slice(0, 5)}`;
      b.onclick = () => {
        gkSel = it;
        if (gkSide() !== it.side) { gkRy += 180; SFX.flip(); }
        redrawGk(); syncGkItems();
      };
      box.appendChild(b);
    });
    $('gkSelCtrl').style.display = gkSel ? '' : 'none';
    if (gkSel) {
      $('gkRs').value = gkSel.s * 100;
      $('gkRr').value = gkSel.r || 0;
    }
  }

  $('gkRs').oninput = e => { if (!gkSel) return; gkSel.s = e.target.value / 100; drawAcrylicFace(gkSide() === 'b' ? gkBk : gkFt, gkSide()); };
  $('gkRr').oninput = e => { if (!gkSel) return; gkSel.r = +e.target.value; drawAcrylicFace(gkSide() === 'b' ? gkBk : gkFt, gkSide()); };
  $('gkFlipItem').onclick = () => {
    if (!gkSel) return;
    const target = gkSel.side === 'f' ? 'b' : 'f';
    if (!(target === 'f' ? gk.peeledF : gk.peeledB)) return toast('对面保护膜还没撕，先翻过去撕膜');
    gkSel.side = target; gkRy += 180; SFX.flip(); redrawGk(); syncGkItems();
  };
  $('gkDelItem').onclick = () => {
    if (!gkSel) return;
    gk.items = gk.items.filter(x => x !== gkSel); gkSel = null;
    SFX.peel(); redrawGk(); syncGkItems();
  };

  $('gkFlipBtn').onclick = () => { gkRy += 180; SFX.flip(); redrawGk(); };
  $('gkClose').onclick = () => gkModal.classList.remove('on');
  $('gkRePeel').onclick = () => { gk.peeledF = gk.peeledB = false; SFX.pop(); redrawGk(); };
  $('gkClearPhoto').onclick = () => { gkPhotoImg = null; SFX.pop(); redrawGk(); syncGkBaseControls(); };
  $('gkUsePhoto').onclick = () => $('gkPhotoFile').click();
  $('gkPhotoFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => { gkPhotoImg = await load(rd.result); redrawGk(); syncGkBaseControls(); };
    rd.readAsDataURL(f);
  };
  ['gkPz', 'gkPx', 'gkPy'].forEach(id => {
    $(id).oninput = e => {
      gk[id.replace('gk', '').toLowerCase()] = +e.target.value;
      redrawGk();
    };
  });

  $('gkUploadStk').onclick = () => $('gkStkFile').click();
  $('gkStkFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      const i = await load(rd.result), k = Math.min(1, 480 / Math.max(i.width, i.height)), c = mk(Math.round(i.width * k), Math.round(i.height * k));
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      const src = c.toDataURL('image/png');
      await addGkSticker({ name: f.name.replace(/\.[^.]+$/, '').slice(0, 10) || '贴纸', src });
    };
    rd.readAsDataURL(f);
  };
  $('gkOpenCut').onclick = () => openCutout(cur ? cur.img : null);

  let gkTxtColor = '#1c1c1d';
  const tcBox = $('gkTextColor');
  ['#1c1c1d', '#ffffff', '#e6637e', '#3a66b8', '#f2cf4e'].forEach(c => {
    const b = document.createElement('button');
    b.className = 'dot' + (c === gkTxtColor ? ' on' : '');
    b.style.background = c;
    b.onclick = () => {
      gkTxtColor = c;
      [...tcBox.children].forEach(x => x.classList.remove('on'));
      b.classList.add('on');
    };
    tcBox.appendChild(b);
  });
  const txtCp = document.createElement('label');
  txtCp.className = 'gkColorPick';
  txtCp.title = '自定义写字颜色';
  const txtCi = document.createElement('input');
  txtCi.type = 'color';
  txtCi.value = gkTxtColor;
  txtCi.oninput = e => {
    gkTxtColor = e.target.value;
    txtCp.style.background = e.target.value;
    [...tcBox.children].forEach(x => x.classList.remove('on'));
    txtCp.classList.add('on');
  };
  txtCp.appendChild(txtCi);
  tcBox.appendChild(txtCp);

  $('gkAddText').onclick = () => {
    const side = gkSide();
    if (!(side === 'f' ? gk.peeledF : gk.peeledB)) return toast('先撕掉这面保护膜再写字');
    const txt = $('gkTextVal').value.trim();
    if (!txt) return toast('先写点字呀');
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    const it = { pen: 'paint', color: gkTxtColor, text: txt, r: 0, side };
    measure(it);
    it.s = Math.min(0.9, (S.w * 0.72) / it.w);
    it.x = S.w / 2; it.y = S.h * 0.78;
    gk.items.push(it); gkSel = it; $('gkTextVal').value = '';
    SFX.pop(); redrawGk(); syncGkItems();
  };

  [...$('gkTabs').children].forEach(b => {
    b.onclick = () => {
      [...$('gkTabs').children].forEach(x => x.classList.toggle('on', x === b));
      document.querySelectorAll('.gkPanel').forEach(p => p.classList.toggle('on', p.id === b.dataset.p));
    };
  });

  function composeGukaShow() {
    const S = GK_SIZES[gk.size] || GK_SIZES.rect;
    const f = mk(S.w, S.h), b = mk(S.w, S.h);
    drawAcrylicFace(f, 'f'); drawAcrylicFace(b, 'b');
    const W = S.w * 2 + 160, H = S.h + 190, c = mk(W, H), x = c.getContext('2d');
    x.fillStyle = '#f1f0ee'; x.fillRect(0, 0, W, H);
    x.save(); x.shadowColor = 'rgba(0,0,0,0.18)'; x.shadowBlur = 24; x.shadowOffsetY = 12;
    x.drawImage(f, 52, 74); x.drawImage(b, S.w + 108, 74);
    x.restore();
    x.fillStyle = '#8b8b8e'; x.font = 'italic 400 22px Georgia,serif';
    x.fillText('acrylic guka · peel apart.', 56, H - 44);
    return c;
  }
  $('gkSaveFront').onclick = () => { const S = GK_SIZES[gk.size]; const c = mk(S.w, S.h); drawAcrylicFace(c, 'f'); saveCanvas(c, `亚克力咕卡正面-${Date.now()}.png`); };
  $('gkSaveBack').onclick = () => { const S = GK_SIZES[gk.size]; const c = mk(S.w, S.h); drawAcrylicFace(c, 'b'); saveCanvas(c, `亚克力咕卡背面-${Date.now()}.png`); };
  $('gkSaveShow').onclick = () => saveCanvas(composeGukaShow(), `亚克力咕卡双面-${Date.now()}.png`);

  window.openGuka = async function (rec) {
    gk = { size: 'rect', tint: 'clear', pz: 100, px: 0, py: 0, peeledF: false, peeledB: false, items: [] };
    gkSel = null; gkRy = 0; gkPhotoImg = null;
    if (rec && rec.img) {
      try { gkPhotoImg = await load(rec.img); } catch (e) {}
    }
    gkModal.classList.add('on');
    syncGkBaseControls();
    renderGkPresets();
    syncGkItems();
    redrawGk();
    SFX.pop();
  };
})();