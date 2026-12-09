// "Play together": a thin client for the room server in src/server/lights.js.
// Rooms are joined with a 6-letter invite code. Positions stream at ~10 Hz;
// decorations are sent as events and replayed for anyone who joins later.

export function createNet(handlers) {
  let ws = null;
  let me = null;
  let code = null;
  let pending = null;
  const queue = [];
  // everything decorated on this computer, online or not, so that opening or
  // joining a village shares what was already done here
  const mine = [];

  function connect() {
    return new Promise((resolve, reject) => {
      if (ws && ws.readyState === 1) return resolve();
      const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
      ws = new WebSocket(url);
      ws.onopen = () => {
        while (queue.length) ws.send(queue.shift());
        resolve();
      };
      ws.onerror = () => reject(new Error('Could not reach the village server.'));
      ws.onclose = () => {
        if (code) handlers.onDisconnect?.();
        code = null;
      };
      ws.onmessage = (e) => {
        let msg;
        try {
          msg = JSON.parse(e.data);
        } catch {
          return;
        }
        if (msg.type === 'room') {
          me = msg.id;
          code = msg.code;
          handlers.onRoom?.(msg);
          for (const ev of mine) send({ type: 'event', event: ev });
          pending?.resolve(msg);
          pending = null;
        } else if (msg.type === 'error') {
          handlers.onError?.(msg.message);
          pending?.reject(new Error(msg.message));
          pending = null;
        } else if (msg.type === 'hello') handlers.onHello?.(msg.id, msg.name);
        else if (msg.type === 'state') handlers.onState?.(msg.id, msg.state);
        else if (msg.type === 'event') handlers.onEvent?.(msg.event, msg.id);
        else if (msg.type === 'leave') handlers.onLeave?.(msg.id);
      };
    });
  }
  function send(obj) {
    const data = JSON.stringify(obj);
    if (ws && ws.readyState === 1) ws.send(data);
    else queue.push(data);
  }
  async function request(obj) {
    await connect();
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      send(obj);
    });
  }

  return {
    get code() {
      return code;
    },
    get id() {
      return me;
    },
    get online() {
      return Boolean(code);
    },
    create: (name) => request({ type: 'create', name }),
    join: (joinCode, name) => request({ type: 'join', code: joinCode, name }),
    state: (state) => code && send({ type: 'state', state }),
    event(event) {
      mine.push(event);
      if (code) send({ type: 'event', event });
    },
  };
}
