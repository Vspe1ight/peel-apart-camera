/**
 * Peel Apart Camera · 共享相册 & 一起贴 MCP Worker
 * 部署到 Cloudflare Worker 后：
 * 1. 绑定一个 KV Namespace，变量名设为 PEEL_KV
 * 2. 在环境变量（可选）设置 MCP_TOKEN 用来校验请求
 * 3. 在 Aru 里添加 MCP 服务，地址填：https://你的worker域名/mcp
 */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

async function getAlbum(env, room = 'default') {
  if (!env.PEEL_KV) return [];
  const raw = await env.PEEL_KV.get(`album:${room}`);
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

async function saveAlbum(env, room = 'default', list = []) {
  if (!env.PEEL_KV) throw new Error('未绑定 PEEL_KV');
  // 最多保留最近 30 张，避免单 key 超过 KV 25MB 限制
  const trimmed = list.slice(0, 30);
  await env.PEEL_KV.put(`album:${room}`, JSON.stringify(trimmed));
  return trimmed;
}

const MCP_TOOLS = [
  {
    name: 'list_shared_photos',
    description: '查看共享相册里夏采薇同步过来的撕拉片列表（包含 id、场景、时间、正背面涂鸦数）',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', description: '房间标识，默认 default' }
      }
    }
  },
  {
    name: 'view_shared_photo',
    description: '查看某张共享撕拉片的详细信息，包括她写的字和贴纸',
    inputSchema: {
      type: 'object',
      properties: {
        photoId: { type: 'number', description: '照片 id' },
        room: { type: 'string', description: '房间标识，默认 default' }
      },
      required: ['photoId']
    }
  },
  {
    name: 'add_note_on_photo',
    description: '在指定撕拉片的正面或背面写一句话（手写体/钢笔/油漆笔等），她同步后就能在相纸上看到',
    inputSchema: {
      type: 'object',
      properties: {
        photoId: { type: 'number', description: '照片 id' },
        text: { type: 'string', description: '要写的文字，支持换行' },
        side: { type: 'string', enum: ['back', 'tl', 'tr', 'bl', 'br'], description: '位置：back 背面，tl/tr/bl/br 正面四角，默认 back' },
        pen: { type: 'string', enum: ['gel', 'marker', 'fountain', 'paint'], description: '笔刷：gel 签字笔，marker 荧光笔，fountain 钢笔，paint 油漆笔，默认 fountain' },
        color: { type: 'string', description: '十六进制颜色，例如 #ffffff 或 #1c1c1d' },
        room: { type: 'string', description: '房间标识，默认 default' }
      },
      required: ['photoId', 'text']
    }
  }
];

async function handleMcp(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return json({ jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null }, 400);

  const { id, method, params } = body;

  if (method === 'initialize') {
    return json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'peel-apart-shared', version: '1.0.0' }
      }
    });
  }

  if (method === 'notifications/initialized') {
    return new Response(null, { status: 204, headers: CORS });
  }

  if (method === 'tools/list') {
    return json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
  }

  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments || {};
    const room = args.room || 'default';

    if (name === 'list_shared_photos') {
      const list = await getAlbum(env, room);
      const summary = list.map(p => ({
        id: p.id,
        label: p.label || '未命名',
        time: p.time || 'day',
        fmt: p.fmt || 'classic',
        itemsCount: (p.items || []).length,
        updatedAt: p.updatedAt || p.id
      }));
      return json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] }
      });
    }

    if (name === 'view_shared_photo') {
      const list = await getAlbum(env, room);
      const photo = list.find(p => p.id === Number(args.photoId));
      if (!photo) {
        return json({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: '没找到这张照片' }] } });
      }
      const info = {
        id: photo.id,
        label: photo.label,
        frame: photo.frame,
        filter: photo.filter,
        items: (photo.items || []).map(it => ({
          side: it.side === 'b' ? '背面' : '正面',
          type: it.src ? '贴纸' : (it.text != null ? '文字' : '手绘'),
          text: it.text || it.name || ''
        }))
      };
      return json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] }
      });
    }

    if (name === 'add_note_on_photo') {
      const list = await getAlbum(env, room);
      const idx = list.findIndex(p => p.id === Number(args.photoId));
      if (idx < 0) {
        return json({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: '没找到这张照片' }] } });
      }
      const photo = list[idx];
      const pos = args.side || 'back';
      const pen = args.pen || 'fountain';
      const color = args.color || (pos === 'back' ? '#ffffff' : '#1c1c1d');
      const isBack = pos === 'back';
      const item = {
        pen,
        color,
        text: String(args.text).slice(0, 60),
        pos,
        size: 0.8,
        side: isBack ? 'b' : 'f',
        s: 0.8,
        r: 0,
        x: isBack ? 380 : (pos[1] === 'l' ? 180 : 580),
        y: isBack ? 540 : (pos[0] === 't' ? 140 : 860),
        by: '沈语难'
      };
      photo.items = photo.items || [];
      photo.items.push(item);
      photo.updatedAt = Date.now();
      list[idx] = photo;
      await saveAlbum(env, room, list);
      return json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: `已经在照片 ${photo.id} 的${isBack ? '背面' : '正面'}写上：${item.text}` }] }
      });
    }

    return json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Unknown tool' } });
  }

  return json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);

    if (url.pathname === '/mcp' && request.method === 'POST') {
      return handleMcp(request, env);
    }

    if (url.pathname === '/api/album' && request.method === 'GET') {
      const room = url.searchParams.get('room') || 'default';
      const list = await getAlbum(env, room);
      return json({ ok: true, list });
    }

    if (url.pathname === '/api/sync' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body || !body.photo) return json({ ok: false, msg: '缺少照片数据' }, 400);
      const room = body.room || 'default';
      const list = await getAlbum(env, room);
      const idx = list.findIndex(x => x.id === body.photo.id);
      if (idx >= 0) list[idx] = body.photo;
      else list.unshift(body.photo);
      await saveAlbum(env, room, list);
      return json({ ok: true });
    }

    return json({ ok: true, service: 'peel-apart-mcp' });
  }
};
