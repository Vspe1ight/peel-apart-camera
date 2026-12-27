// Cloudflare Worker 一人一码激活后台（零依赖）
// 需要绑定的 KV namespace：CODES
// 需要设置的 Secret（环境变量）：ADMIN_KEY（你的管理密码，发码后台登录用）

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (n) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `PEEL-${seg(4)}-${seg(4)}`;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (!env.CODES) {
      return json({ ok: false, msg: 'Worker 尚未绑定名为 CODES 的 KV Namespace' }, 500);
    }

    // 1. 前端核销接口：一码只解锁一台设备
    if (path === '/verify' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const code = String(body.code || '').trim().toUpperCase();
      const deviceId = String(body.deviceId || '').trim();
      if (!code || !deviceId) return json({ ok: false, msg: '缺少激活码或设备标识' }, 400);

      const key = `code:${code}`;
      const record = await env.CODES.get(key, 'json');
      if (!record) return json({ ok: false, msg: '激活码无效，请检查是否输错' }, 404);
      if (record.disabled) return json({ ok: false, msg: '该激活码已被作废' }, 403);

      // 已经被其他设备用过 -> 拒绝
      if (record.usedBy && record.usedBy !== deviceId) {
        return json({ ok: false, msg: '该激活码已被其他人使用，一码仅限解锁一人' }, 403);
      }

      // 首次使用 -> 写入绑定设备
      if (!record.usedBy) {
        record.usedBy = deviceId;
        record.activatedAt = new Date().toISOString();
        await env.CODES.put(key, JSON.stringify(record));
      }

      return json({ ok: true, msg: '激活成功', token: `${code}:${deviceId.slice(0, 12)}` });
    }

    // 2. 管理员接口校验
    const checkAdmin = () => {
      if (!env.ADMIN_KEY) return false;
      return request.headers.get('X-Admin-Key') === env.ADMIN_KEY;
    };

    if (path === '/api/codes' && request.method === 'GET') {
      if (!checkAdmin()) return json({ ok: false, msg: '管理密码不对' }, 401);
      const list = await env.CODES.list({ prefix: 'code:' });
      const items = await Promise.all(
        list.keys.map(async (k) => {
          const val = (await env.CODES.get(k.name, 'json')) || {};
          return { code: k.name.slice(5), ...val };
        })
      );
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      return json({ ok: true, items });
    }

    if (path === '/api/generate' && request.method === 'POST') {
      if (!checkAdmin()) return json({ ok: false, msg: '管理密码不对' }, 401);
      const body = await request.json().catch(() => ({}));
      const count = Math.max(1, Math.min(50, Number(body.count) || 5));
      const note = String(body.note || '').slice(0, 40);
      const created = [];
      for (let i = 0; i < count; i++) {
        let code = genCode();
        while (await env.CODES.get(`code:${code}`)) code = genCode();
        const rec = { createdAt: new Date().toISOString(), note, usedBy: '', activatedAt: '', disabled: false };
        await env.CODES.put(`code:${code}`, JSON.stringify(rec));
        created.push(code);
      }
      return json({ ok: true, codes: created });
    }

    if (path === '/api/action' && request.method === 'POST') {
      if (!checkAdmin()) return json({ ok: false, msg: '管理密码不对' }, 401);
      const body = await request.json().catch(() => ({}));
      const code = String(body.code || '').trim().toUpperCase();
      const action = body.action;
      const key = `code:${code}`;
      const rec = await env.CODES.get(key, 'json');
      if (!rec) return json({ ok: false, msg: '找不到这个激活码' }, 404);
      if (action === 'disable') rec.disabled = true;
      else if (action === 'enable') rec.disabled = false;
      else if (action === 'reset') { rec.usedBy = ''; rec.activatedAt = ''; rec.disabled = false; }
      else if (action === 'delete') { await env.CODES.delete(key); return json({ ok: true }); }
      await env.CODES.put(key, JSON.stringify(rec));
      return json({ ok: true, record: rec });
    }

    // 3. 浏览器可视化发码后台：访问 https://你的worker域名/admin
    if (path === '/admin' && request.method === 'GET') {
      return new Response(ADMIN_HTML, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    return json({ ok: true, service: 'peel-apart-auth' });
  },
};

const ADMIN_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>peel apart. · 激活码后台</title>
<style>
body{font-family:-apple-system,"PingFang SC",sans-serif;background:#f4f4f3;color:#1c1c1d;margin:0;padding:24px 16px 60px}
.wrap{max-width:520px;margin:0 auto}
h1{font:italic 400 24px Georgia,serif;margin:0 0 4px}
.sub{font-size:11px;color:#888;letter-spacing:2px;margin-bottom:18px}
.card{background:#fff;border:1px solid #e1e0e0;border-radius:18px;padding:16px;margin-bottom:14px}
input,button{font:inherit;border-radius:12px;border:1px solid #dcdcdc;padding:10px 12px}
input{width:100%;box-sizing:border-box;margin-bottom:10px}
button{background:#fff;cursor:pointer;padding:8px 14px;border-radius:999px;font-size:13px}
.dark{background:#1c1c1d;color:#fff;border-color:#1c1c1d}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.item{border-top:1px solid #eee;padding:10px 0;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px}
.item:first-child{border-top:0}
.code{font-family:ui-monospace,monospace;font-weight:600;letter-spacing:1px}
.tag{font-size:11px;padding:2px 8px;border-radius:999px;background:#eee;color:#555}
.tag.ok{background:#e7f5ea;color:#276738}
.tag.used{background:#fceaea;color:#a8323e}
textarea{width:100%;box-sizing:border-box;border:1px solid #dcdcdc;border-radius:12px;padding:10px;font-family:ui-monospace,monospace;font-size:12px;margin-top:10px}
</style>
</head>
<body>
<div class="wrap">
  <h1>peel apart. auth</h1>
  <div class="sub">激活码生成与核销管理后台</div>
  <div class="card">
    <input id="key" type="password" placeholder="输入你设置的 ADMIN_KEY 管理密码">
    <div class="row">
      <button class="dark" onclick="loadList()">登录 / 刷新列表</button>
    </div>
  </div>
  <div class="card" id="panel" style="display:none">
    <div class="row" style="margin-bottom:10px">
      <input id="note" placeholder="备注（可选，比如：小红书/姐妹名）" style="margin:0;flex:1">
    </div>
    <div class="row">
      <button class="dark" onclick="gen(1)">生成 1 个</button>
      <button class="dark" onclick="gen(5)">生成 5 个</button>
      <button class="dark" onclick="gen(10)">生成 10 个</button>
      <button onclick="copyNew()">复制刚生成的码</button>
    </div>
    <textarea id="out" rows="4" readonly placeholder="新生成的激活码会显示在这里…" style="display:none"></textarea>
  </div>
  <div class="card" id="listBox" style="display:none"></div>
</div>
<script>
const $=id=>document.getElementById(id);
let lastGen=[];
const hdr=()=>({'Content-Type':'application/json','X-Admin-Key':$('key').value.trim()});
async function loadList(){
  const r=await fetch('/api/codes',{headers:hdr()});
  const j=await r.json();
  if(!r.ok)return alert(j.msg||'密码不对');
  localStorage.setItem('peel_admin_k',$('key').value.trim());
  $('panel').style.display='';$('listBox').style.display='';
  const box=$('listBox');
  if(!j.items.length){box.innerHTML='<div style="color:#888;font-size:13px">还没有激活码，点上方按钮生成吧</div>';return}
  box.innerHTML=j.items.map(it=>{
    const st=it.disabled?'已作废':it.usedBy?'已解锁':'未使用';
    const cls=it.disabled||it.usedBy?'used':'ok';
    return '<div class="item"><div><div class="code">'+it.code+' <span class="tag '+cls+'">'+st+'</span></div><div style="font-size:11px;color:#888;margin-top:3px">'+(it.note?it.note+' · ':'')+(it.activatedAt?'激活于 '+it.activatedAt.slice(0,16).replace('T',' '):'尚未激活')+'</div></div><div class="row"><button onclick="act(\\''+it.code+'\\',\\'reset\\')">重置</button><button onclick="act(\\''+it.code+'\\',\\''+(it.disabled?'enable':'disable')+'\\')">'+(it.disabled?'启用':'作废')+'</button><button onclick="act(\\''+it.code+'\\',\\'delete\\')">删</button></div></div>';
  }).join('');
}
async function gen(count){
  const r=await fetch('/api/generate',{method:'POST',headers:hdr(),body:JSON.stringify({count,note:$('note').value.trim()})});
  const j=await r.json();
  if(!r.ok)return alert(j.msg||'失败');
  lastGen=j.codes;$('out').style.display='';$('out').value=lastGen.join('\\n');
  loadList();
}
function copyNew(){
  if(!lastGen.length)return alert('先点上面生成激活码');
  navigator.clipboard.writeText(lastGen.join('\\n')).then(()=>alert('已复制 '+lastGen.length+' 个激活码'));
}
async function act(code,action){
  await fetch('/api/action',{method:'POST',headers:hdr(),body:JSON.stringify({code,action})});
  loadList();
}
const saved=localStorage.getItem('peel_admin_k');
if(saved){$('key').value=saved;loadList()}
</script>
</body>
</html>`;
