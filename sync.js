(function () {
  const WORKER_URL = 'https://tiny-breeze-9848-peel-apart-mcp.2776520369.workers.dev';
  const ROOM = 'default';

  // 自动查找 localStorage 中的相册数组 key
  function findAlbumKey() {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      try {
        const v = JSON.parse(localStorage.getItem(k));
        if (Array.isArray(v) && (v.length === 0 || (v[0] && typeof v[0].id !== 'undefined' && Array.isArray(v[0].items)))) {
          return k;
        }
      } catch (e) {}
    }
    return null;
  }

  async function pullAlbum() {
    const res = await fetch(`${WORKER_URL}/api/album?room=${encodeURIComponent(ROOM)}`);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.list)) return 0;

    const key = findAlbumKey();
    if (!key) return 0;

    let localList = [];
    try { localList = JSON.parse(localStorage.getItem(key)) || []; } catch (e) {}

    let changed = 0;
    const map = new Map(localList.map(p => [p.id, p]));
    for (const remote of data.list) {
      const local = map.get(remote.id);
      if (!local) {
        localList.unshift(remote);
        changed++;
      } else if ((remote.updatedAt || 0) > (local.updatedAt || 0)) {
        map.set(remote.id, remote);
        const idx = localList.findIndex(p => p.id === remote.id);
        if (idx >= 0) localList[idx] = remote;
        changed++;
      }
    }

    if (changed > 0) {
      localStorage.setItem(key, JSON.stringify(localList));
    }
    return changed;
  }

  async function pushLatest() {
    const key = findAlbumKey();
    if (!key) return 0;
    let localList = [];
    try { localList = JSON.parse(localStorage.getItem(key)) || []; } catch (e) {}
    let pushed = 0;
    for (const photo of localList.slice(0, 10)) {
      await fetch(`${WORKER_URL}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: ROOM, photo })
      });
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
        await pushLatest();
        const updated = await pullAlbum();
        btn.textContent = updated > 0 ? `已同步 ${updated} 张 ✓` : '已是最新 ✓';
        if (updated > 0) {
          setTimeout(() => location.reload(), 600);
        }
      } catch (e) {
        btn.textContent = '同步失败';
      } finally {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = '☁ 同步相册';
        }, 1800);
      }
    };
    document.body.appendChild(btn);
  }

  window.addEventListener('DOMContentLoaded', () => {
    createSyncButton();
    pullAlbum().catch(() => {});
  });
})();
