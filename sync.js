(function () {
  const WORKER_URL = 'https://tiny-breeze-9848-peel-apart-mcp.2776520369.workers.dev';
  const ROOM = 'vv_yunan';
  const DB_NAME = 'peel_web';
  const DB_VER = 2;
  const STORE_NAME = 'p';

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

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => {
      createSyncButton();
      pullAlbum().catch(() => {});
    });
  } else {
    createSyncButton();
    pullAlbum().catch(() => {});
  }
})();