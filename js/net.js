/** 戦え！田中さん！ — PeerJS による P2P 同期（ホスト権威）
 * MkMk Street の通信方式を踏襲:
 * - ホストが部屋コード付き Peer ID を公開
 * - ゲストは DataChannel でホストへ接続
 * - 操作はホストへ送り、ホストが権威的に状態を配信
 * - フレンド招待は、端末ごとのフレンドIDで待ち合わせる
 */

import { friendPeerId } from './friends.js';

const PEER_CDN = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const PEER_PREFIX = 'tanaka-';

let PeerCtor = null;

export async function ensurePeerJS() {
  if (window.Peer) {
    PeerCtor = window.Peer;
    return PeerCtor;
  }
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEER_CDN;
    s.onload = resolve;
    s.onerror = () => reject(new Error('PeerJSの読み込みに失敗しました'));
    document.head.appendChild(s);
  });
  PeerCtor = window.Peer;
  return PeerCtor;
}

function randomRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

/**
 * ネットワーカー
 * - host: ゲーム状態を権威的に保持し、ゲストへ配信
 * - guest: 操作をホストへ送り、状態を受信
 */
export function createNet({ role, roomCode, onEvent, onStatus }) {
  const code = (roomCode || randomRoomCode()).toUpperCase();
  const peerId = role === 'host' ? `${PEER_PREFIX}${code}` : undefined;

  let peer = null;
  let hostConn = null;
  const clients = new Map();
  let ready = false;
  let myId = null;
  let destroyed = false;
  let reconnecting = false;

  const status = (msg, kind = 'info') => onStatus?.({ msg, kind });

  function bindGuestConn(conn) {
    hostConn = conn;
    conn.on('data', (data) => onEvent?.({ from: 'host', data }));
    conn.on('close', () => {
      if (destroyed || reconnecting) return;
      status('ホストとの接続が切れました', 'error');
      onEvent?.({ from: 'host', data: { type: 'host_left' } });
    });
    conn.on('error', (e) => {
      status(`接続エラー: ${e?.type || e?.message || e}`, 'error');
    });
  }

  async function openGuestConn() {
    if (!peer || peer.destroyed) throw new Error('Peerが利用できません');
    const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('ホストへの接続がタイムアウトしました')), 15000);
      conn.on('open', () => {
        clearTimeout(t);
        status('ホストに接続しました', 'ok');
        resolve();
      });
      conn.on('error', (e) => {
        clearTimeout(t);
        reject(e);
      });
    });
    bindGuestConn(conn);
  }

  async function start() {
    destroyed = false;
    await ensurePeerJS();
    peer = new PeerCtor(peerId, {
      debug: 1,
    });

    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Peer接続がタイムアウトしました')), 15000);
      peer.on('open', (id) => {
        clearTimeout(t);
        myId = id;
        ready = true;
        status(role === 'host' ? `部屋 ${code} を作成しました` : `接続ID: ${id}`, 'ok');
        resolve(id);
      });
      peer.on('error', (err) => {
        status(`Peerエラー: ${err.type || err.message}`, 'error');
        if (!ready) {
          clearTimeout(t);
          reject(err);
        } else if (role === 'guest' && !destroyed) {
          onEvent?.({ from: 'host', data: { type: 'host_left', reason: err.type || 'peer_error' } });
        }
      });
      peer.on('disconnected', () => {
        if (destroyed) return;
        status('シグナリングから切断 — 再接続を試行中…', 'warn');
        try {
          peer.reconnect();
        } catch (_) { /* ignore */ }
      });
    });

    if (role === 'host') {
      peer.on('connection', (conn) => {
        setupClient(conn);
      });
    } else {
      await openGuestConn();
    }

    return { roomCode: code, peerId: myId };
  }

  function setupClient(conn) {
    conn.on('open', () => {
      clients.set(conn.peer, conn);
      status('相手が部屋に入りました', 'ok');
      onEvent?.({ from: conn.peer, data: { type: 'peer_joined', peerId: conn.peer } });
    });
    conn.on('data', (data) => onEvent?.({ from: conn.peer, data }));
    conn.on('close', () => {
      clients.delete(conn.peer);
      status('相手との接続が切れました', 'warn');
      onEvent?.({ from: conn.peer, data: { type: 'peer_left', peerId: conn.peer } });
    });
  }

  async function reconnect() {
    if (role !== 'guest') throw new Error('ゲストのみ再接続できます');
    if (destroyed) throw new Error('ネットは破棄済みです');
    reconnecting = true;
    status('再接続中…', 'warn');
    try {
      try { hostConn?.close(); } catch (_) { /* ignore */ }
      hostConn = null;

      if (!peer || peer.destroyed) {
        ready = false;
        myId = null;
        peer = null;
        await ensurePeerJS();
        peer = new PeerCtor(undefined, { debug: 1 });
        await new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error('Peer再接続がタイムアウトしました')), 15000);
          peer.on('open', (id) => {
            clearTimeout(t);
            myId = id;
            ready = true;
            resolve(id);
          });
          peer.on('error', (err) => {
            if (!ready) {
              clearTimeout(t);
              reject(err);
            }
          });
          peer.on('disconnected', () => {
            if (destroyed) return;
            try { peer.reconnect(); } catch (_) { /* ignore */ }
          });
        });
      } else if (peer.disconnected) {
        await new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error('シグナリング再接続がタイムアウトしました')), 10000);
          peer.once('open', () => {
            clearTimeout(t);
            resolve();
          });
          try {
            peer.reconnect();
          } catch (e) {
            clearTimeout(t);
            reject(e);
          }
        });
      }

      await openGuestConn();
      status('再接続しました', 'ok');
      return { roomCode: code, peerId: myId };
    } finally {
      reconnecting = false;
    }
  }

  function sendToHost(data) {
    if (role !== 'guest' || !hostConn?.open) return false;
    hostConn.send(data);
    return true;
  }

  function broadcast(data) {
    if (role !== 'host') return;
    for (const conn of clients.values()) {
      if (conn.open) conn.send(data);
    }
  }

  function sendTo(peerIdTarget, data) {
    const conn = clients.get(peerIdTarget);
    if (conn?.open) conn.send(data);
  }

  function destroy() {
    destroyed = true;
    ready = false;
    try {
      hostConn?.close();
      for (const c of clients.values()) c.close();
      peer?.destroy();
    } catch (_) { /* ignore */ }
    hostConn = null;
    clients.clear();
    peer = null;
  }

  return {
    role,
    get roomCode() { return code; },
    get peerId() { return myId; },
    get clientCount() { return clients.size; },
    get connected() {
      if (destroyed || !ready) return false;
      if (role === 'host') return !!(peer && !peer.destroyed);
      return !!(hostConn && hostConn.open);
    },
    start,
    reconnect,
    sendToHost,
    broadcast,
    sendTo,
    destroy,
  };
}

function bindMatchConnection(conn, role, onEvent, onStatus) {
  conn.__match = true;
  const peerId = conn.peer;
  const emit = (data) => onEvent?.({ from: role === 'guest' ? 'host' : peerId, data });
  conn.on('data', emit);
  conn.on('close', () => {
    onStatus?.({ msg: '相手との接続が切れました', kind: 'warn' });
    emit(role === 'guest' ? { type: 'host_left' } : { type: 'peer_left', peerId });
  });
  conn.on('error', (e) => {
    onStatus?.({ msg: `接続エラー: ${e?.type || e?.message || e}`, kind: 'error' });
  });
  return peerId;
}

/**
 * フレンド招待で開いた DataChannel を、部屋と同じホスト権威の通信にする。
 * 招待した側がホスト、受けた側がゲスト。
 */
export function createNetFromConnection({ role, conn, onEvent, onStatus }) {
  const peerId = bindMatchConnection(conn, role, onEvent, onStatus);
  const status = (msg, kind = 'info') => onStatus?.({ msg, kind });
  status(role === 'host' ? 'フレンドの招待を送りました' : 'フレンドの招待を受けました', 'ok');
  return {
    role,
    friendMatch: true,
    get roomCode() { return 'フレンド'; },
    get peerId() { return peerId; },
    get clientCount() { return role === 'host' && conn.open ? 1 : 0; },
    get connected() { return Boolean(conn?.open); },
    async start() {
      return { roomCode: 'フレンド', peerId };
    },
    async reconnect() {
      throw new Error('フレンドの招待は、もう一度送ってください');
    },
    sendToHost(data) {
      if (role !== 'guest' || !conn.open) return false;
      conn.send(data);
      return true;
    },
    broadcast(data) {
      if (role !== 'host' || !conn.open) return;
      conn.send(data);
    },
    sendTo(_peerIdTarget, data) {
      if (role !== 'host' || !conn.open) return;
      conn.send(data);
    },
    destroy() {
      try { conn.close(); } catch (_) { /* ignore */ }
    },
  };
}

/**
 * ゲームを開いているあいだ、自分のフレンドIDで招待を待つ。
 */
export function createPresence({ code, onEvent, onStatus }) {
  const peerId = friendPeerId(code);
  let peer = null;
  let ready = false;
  let destroyed = false;
  let myId = null;

  const status = (msg, kind = 'info') => onStatus?.({ msg, kind });

  function watchIncoming(conn) {
    conn.on('data', (data) => {
      if (conn.__match) return;
      onEvent?.({ from: conn.peer, conn, data });
    });
    conn.on('close', () => {
      if (conn.__match) return;
      onEvent?.({ from: conn.peer, conn, data: { type: 'invite_closed' } });
    });
  }

  async function start() {
    destroyed = false;
    await ensurePeerJS();
    peer = new PeerCtor(peerId, { debug: 1 });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('フレンドの接続がタイムアウトしました')), 15000);
      peer.on('open', (id) => {
        clearTimeout(t);
        myId = id;
        ready = true;
        status('フレンドの招待を受けられます', 'ok');
        resolve(id);
      });
      peer.on('error', (err) => {
        status(`Peerエラー: ${err.type || err.message}`, 'error');
        if (!ready) {
          clearTimeout(t);
          reject(err);
        }
      });
      peer.on('disconnected', () => {
        if (destroyed) return;
        try { peer.reconnect(); } catch (_) { /* ignore */ }
      });
    });
    peer.on('connection', (conn) => {
      watchIncoming(conn);
    });
    return { peerId: myId };
  }

  function sendInvite(targetCode, data, { connectMs = 12000, replyMs = 60000 } = {}) {
    if (!peer || peer.destroyed || !ready) return Promise.reject(new Error('フレンドの準備ができていません'));
    const targetId = friendPeerId(targetCode);
    if (!targetId) return Promise.reject(new Error('フレンドコードを確認してください'));
    const conn = peer.connect(targetId, { reliable: true });
    return new Promise((resolve, reject) => {
      let settled = false;
      let replyTimer = null;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        clearTimeout(replyTimer);
        fn(value);
      };
      const connectTimer = setTimeout(() => {
        try { conn.close(); } catch (_) { /* ignore */ }
        finish(reject, new Error('相手がゲームを開いていません'));
      }, connectMs);
      conn.on('open', () => {
        clearTimeout(connectTimer);
        conn.send(data);
        replyTimer = setTimeout(() => {
          try { conn.close(); } catch (_) { /* ignore */ }
          finish(reject, new Error('相手が応答しませんでした'));
        }, replyMs);
      });
      conn.on('data', (msg) => {
        if (conn.__match || msg?.type !== 'invite_reply') return;
        finish(resolve, { conn, msg });
      });
      conn.on('error', (err) => {
        const type = err?.type || '';
        finish(reject, new Error(type === 'peer-unavailable' ? '相手がゲームを開いていません' : (err?.message || '招待が届きませんでした')));
      });
      conn.on('close', () => {
        finish(reject, new Error('招待の接続が切れました'));
      });
    });
  }

  function reply(conn, data) {
    if (!conn?.open) return false;
    conn.send(data);
    return true;
  }

  function destroy() {
    destroyed = true;
    ready = false;
    try { peer?.destroy(); } catch (_) { /* ignore */ }
    peer = null;
  }

  return {
    get peerId() { return myId; },
    get connected() { return Boolean(ready && !destroyed && peer && !peer.destroyed); },
    start,
    sendInvite,
    reply,
    destroy,
  };
}
