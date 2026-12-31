(function () {
  const WORKER_URL = 'https://tiny-breeze-9848-peel-apart-mcp.2776520369.workers.dev';
  const ROOM = 'vv_yunan';
  const DB_NAME = 'peel_web';
  const DB_VER = 2;
  const STORE_NAME = 'p';

  const PATCH_VER = '2026.12.31-v2.5';
  const PATCH_LOG = {
    ver: 'v2.5 · 2026.12.31',
    items: [
      '新增「直接拍照（普通照片）」：首页一键调用相机直拍，原图直出并存入相册，无需走撕拉片显影流程',
      '成片保存栏新增「存原图」按钮，支持随时预览、分享或下载原始图片'
    ]
  };

  let lastOpenedPhotoId = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('stk')) db.createObjectStore('stk', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllPhotos() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function putPhoto(photo) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(photo);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function pullAlbum() {
    const res = await fetch(`${WORKER_URL}/api/album?room=${encodeURIComponent(ROOM)}`);
    if (!res.ok) throw new Error('拉取失败 ' + res.status);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.list)) return 0;

    const localList = await getAllPhotos();
    const map = new Map(localList.map(p => [p.id, p]));
    let changed = 0;

    for (const remote of data.list) {
      const local = map.get(remote.id);
      if (!local) {
        await putPhoto(remote);
        changed++;
      } else if ((remote.updatedAt || 0) > (local.updatedAt || 0)) {
        await putPhoto(remote);
        changed++;
      }
    }
    return changed;
  }

  async function pushLatest() {
    const localList = await getAllPhotos();
    localList.sort((a, b) => (b.id || 0) - (a.id || 0));
    let pushed = 0;
    for (const photo of localList.slice(0, 10)) {
      const res = await fetch(`${WORKER_URL}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: ROOM, photo })
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`上传 ${res.status}: ${txt.slice(0, 40)}`);
      }
      const data = await res.json().catch(() => ({}));
      if (data && data.ok === false) {
        throw new Error(data.msg || data.error || '上传被拒绝');
      }
      pushed++;
    }
    return pushed;
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (t) {
      t.textContent = msg;
      t.classList.add('on');
      clearTimeout(window.__peelPlainToastT);
      window.__peelPlainToastT = setTimeout(() => t.classList.remove('on'), 2600);
    } else {
      alert(msg);
    }
  }

  function injectVersionAndChangelog() {
    try {
      const tag = document.getElementById('logVerTag');
      const box = document.getElementById('logContent');
      const modal = document.getElementById('logModal');
      const okBtn = document.getElementById('logOk');
      const openBtn = document.getElementById('openLogBtn');
      if (!box || !modal || !okBtn) return;

      const patchLogUI = () => {
        if (typeof CHANGELOG !== 'undefined' && Array.isArray(CHANGELOG)) {
          if (!CHANGELOG.some(c => c.ver === PATCH_LOG.ver)) {
            CHANGELOG.unshift(PATCH_LOG);
          }
        }
        if (tag) tag.textContent = '版本 ' + PATCH_VER;
        if (!box.dataset.v25Patched && !box.textContent.includes(PATCH_LOG.ver)) {
          const h = document.createElement('div');
          h.style.cssText = 'font-weight:600;margin:8px 0 6px;color:#1c1c1d';
          h.textContent = PATCH_LOG.ver;
          const ul = document.createElement('ul');
          PATCH_LOG.items.forEach(it => {
            const li = document.createElement('li');
            li.textContent = it;
            ul.appendChild(li);
          });
          box.insertBefore(ul, box.firstChild);
          box.insertBefore(h, box.firstChild);
          box.dataset.v25Patched = '1';
        }
      };

      const openPatchedLog = forceSave => {
        if (typeof showLogModal === 'function') {
          showLogModal(false);
        } else {
          modal.classList.add('on');
        }
        box.dataset.v25Patched = '';
        patchLogUI();
        okBtn.onclick = () => {
          modal.classList.remove('on');
          if (forceSave) {
            try { localStorage.setItem('peel_seen_ver', PATCH_VER); } catch (e) {}
          }
        };
      };

      if (typeof CHANGELOG !== 'undefined' && Array.isArray(CHANGELOG)) {
        if (!CHANGELOG.some(c => c.ver === PATCH_LOG.ver)) {
          CHANGELOG.unshift(PATCH_LOG);
        }
      }

      if (openBtn) {
        openBtn.onclick = () => openPatchedLog(false);
      }

      let seen = '';
      let discOk = false;
      try {
        seen = localStorage.getItem('peel_seen_ver') || '';
        discOk = typeof DISCLAIMER_VER !== 'undefined'
          ? localStorage.getItem('peel_disclaimer_ok') === DISCLAIMER_VER
          : !!localStorage.getItem('peel_disclaimer_ok');
      } catch (e) {}

      const licensed = typeof isLicensed === 'function' ? isLicensed() : true;
      if (discOk && licensed && seen !== PATCH_VER) {
        setTimeout(() => openPatchedLog(true), 250);
      }
    } catch (e) {}
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8 = new Uint8Array(n);
    while (n--) u8[n] = bstr.charCodeAt(n);
    return new Blob([u8], { type: mime });
  }

  function ensurePlainModal() {
    let modal = document.getElementById('plain-photo-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'plain-photo-modal';
    modal.className = 'modal';
    modal.style.zIndex = '40';
    modal.innerHTML = `
      <div class="sheet">
        <div class="row" style="justify-content:space-between;margin:0">
          <span style="font-size:12px;color:var(--sub);align-self:center">普通照片 · 原图直出（可长按保存）</span>
          <button class="dark" id="plainCloseBtn" type="button">关闭</button>
        </div>
        <img id="plainPreviewImg" alt="" style="display:block;width:min(100%,320px);max-height:58vh;object-fit:contain;margin:14px auto 8px;border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.16);-webkit-touch-callout:default;user-select:auto;-webkit-user-select:auto">
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="dark" id="plainShareBtn" type="button">存相册 / 分享</button>
          <button id="plainDlBtn" type="button">下载原图</button>
          <button id="plainAlbumBtn" type="button">去相册查看</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.onclick = e => {
      if (e.target === modal) modal.classList.remove('on');
    };
    document.getElementById('plainCloseBtn').onclick = () => modal.classList.remove('on');
    document.getElementById('plainAlbumBtn').onclick = () => {
      modal.classList.remove('on');
      const nAlbum = document.getElementById('nAlbum');
      if (nAlbum) nAlbum.click();
    };
    return modal;
  }

  function openPlainPreview(dataUrl, fileName) {
    const modal = ensurePlainModal();
    const img = document.getElementById('plainPreviewImg');
    img.src = dataUrl;
    const ext = dataUrl.startsWith('data:image/png') ? 'png' : 'jpg';
    const name = fileName || `photo-${Date.now()}.${ext}`;

    const shareBtn = document.getElementById('plainShareBtn');
    shareBtn.style.display = navigator.share ? '' : 'none';
    shareBtn.onclick = async () => {
      try {
        const blob = dataUrlToBlob(dataUrl);
        const file = new File([blob], name, { type: blob.type });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
        } else if (navigator.share) {
          await navigator.share({ title: name, url: dataUrl });
        } else {
          showToast('请长按图片保存到相册');
        }
      } catch (e) {
        if (e && e.name !== 'AbortError') showToast('请长按图片保存到相册');
      }
    };

    document.getElementById('plainDlBtn').onclick = () => {
      const blob = dataUrlToBlob(dataUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast('已开始下载原图');
    };

    modal.classList.add('on');
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = src;
    });
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function drawCover(ctx, img, w, h) {
    const s = Math.max(w / img.width, h / img.height);
    const sx = (img.width - w / s) / 2;
    const sy = (img.height - h / s) * 0.5;
    ctx.drawImage(img, sx, sy, w / s, h / s, 0, 0, w, h);
  }

  function injectPlainPhotoFeature() {
    if (document.getElementById('plainPhotoBtn')) return;
    const pickBtn = document.getElementById('pickPhoto');
    if (pickBtn && pickBtn.parentNode) {
      const btn = document.createElement('button');
      btn.id = 'plainPhotoBtn';
      btn.className = 'subbtn';
      btn.type = 'button';
      btn.textContent = '直接拍照（普通照片）';

      const input = document.createElement('input');
      input.type = 'file';
      input.id = 'plainCameraInput';
      input.accept = 'image/*';
      input.setAttribute('capture', 'environment');
      input.hidden = true;

      btn.onclick = () => input.click();
      input.onchange = async e => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        const rd = new FileReader();
        rd.onload = async () => {
          try {
            const raw = await loadImage(rd.result);
            const k = Math.min(1, 2048 / Math.max(raw.width, raw.height));
            const fullC = makeCanvas(Math.round(raw.width * k), Math.round(raw.height * k));
            fullC.getContext('2d').drawImage(raw, 0, 0, fullC.width, fullC.height);
            const imgData = fullC.toDataURL('image/jpeg', 0.94);

            const thumbC = makeCanvas(380, 485);
            drawCover(thumbC.getContext('2d'), raw, 380, 485);
            const thumbData = thumbC.toDataURL('image/png');

            const now = Date.now();
            const rec = {
              id: now,
              updatedAt: now,
              img: imgData,
              thumb: thumbData,
              mode: 'camera',
              label: '普通照片',
              look: 'custom',
              useBuiltIn: false,
              exposure: 'none',
              pixel: 'normal',
              q: 1,
              peeled: true,
              filter: 'none',
              frame: 'white',
              items: [],
              fmt: 'classic',
              time: 'day',
              stamp: false,
              stampStyle: 'orange',
              stampAt: null
            };
            await putPhoto(rec);
            lastOpenedPhotoId = rec.id;
            showToast('已拍好并存入相册');
            openPlainPreview(imgData, `普通照片-${now}.jpg`);
          } catch (err) {
            showToast('这张照片读取失败了');
          }
        };
        rd.readAsDataURL(f);
      };

      pickBtn.insertAdjacentElement('afterend', btn);
      btn.insertAdjacentElement('afterend', input);
    }

    const grid = document.getElementById('grid');
    if (grid && !grid.__plainTracked) {
      grid.__plainTracked = true;
      grid.addEventListener('click', async e => {
        const card = e.target.closest('#grid > div');
        if (!card) return;
        const idx = Array.prototype.indexOf.call(grid.children, card);
        if (idx < 0) return;
        try {
          const list = await getAllPhotos();
          list.sort((a, b) => (b.id || 0) - (a.id || 0));
          if (list[idx]) lastOpenedPhotoId = list[idx].id;
        } catch (err) {}
      }, true);
    }

    const saveBoth = document.getElementById('saveBoth');
    if (saveBoth && saveBoth.parentNode && !document.getElementById('saveRawBtn')) {
      const rawBtn = document.getElementById('saveRawBtn');
      if (!rawBtn) {
        const newBtn = document.createElement('button');
        newBtn.id = 'saveRawBtn';
        newBtn.type = 'button';
        newBtn.textContent = '存原图';
        newBtn.onclick = async () => {
          try {
            const list = await getAllPhotos();
            list.sort((a, b) => (b.id || 0) - (a.id || 0));
            const target = list.find(p => p.id === lastOpenedPhotoId) || list[0];
            if (!target || !target.img) return showToast('没找到这张照片的原图');
            openPlainPreview(target.img, `原图-${target.id}.jpg`);
          } catch (err) {
            showToast('读取原图失败');
          }
        };
        saveBoth.parentNode.insertBefore(newBtn, saveBoth.parentNode.firstChild);
      }
    }
  }

  function createSyncButton() {
    if (document.getElementById('peel-sync-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'peel-sync-btn';
    btn.textContent = '☁ 同步相册';
    Object.assign(btn.style, {
      position: 'fixed',
      right: '14px',
      bottom: '14px',
      zIndex: '9999',
      padding: '8px 14px',
      borderRadius: '999px',
      border: '1px solid rgba(255,255,255,0.22)',
      background: 'rgba(28, 28, 30, 0.85)',
      color: '#fff',
      fontSize: '12px',
      fontWeight: '500',
      backdropFilter: 'blur(10px)',
      cursor: 'pointer',
      boxShadow: '0 4px 14px rgba(0,0,0,0.25)'
    });

    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = '同步中...';
      try {
        const pushed = await pushLatest();
        const updated = await pullAlbum();
        btn.textContent = updated > 0
          ? `推${pushed} 拉${updated} ✓`
          : `已上传 ${pushed} 张 ✓`;
        if (updated > 0) {
          setTimeout(() => location.reload(), 600);
        }
      } catch (e) {
        btn.textContent = '失败: ' + (e && e.message ? e.message : '未知错误');
      } finally {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = '☁ 同步相册';
        }, 3000);
      }
    };
    document.body.appendChild(btn);
  }

  function init() {
    createSyncButton();
    injectPlainPhotoFeature();
    injectVersionAndChangelog();
    pullAlbum().catch(() => {});
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
