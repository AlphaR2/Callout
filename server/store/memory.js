// @ts-check
// An in-memory store for tests and the offline demo. Same calls as store/pg.js.
export function memoryStore() {
  const rooms = new Map(), events = new Map(), passes = new Map(), docs = new Map();
  return {
    kind: 'memory',
    async getRoom(id) { const r = rooms.get(id); return r ? structuredClone(r) : null; },
    async putRoom(room, link, links) { rooms.set(room.id, structuredClone(room)); for (const l of [link, ...(links || [])].filter(Boolean)) passes.set(l.tokenHash, { roomId: room.id, passId: l.passId }); },
    async findPass(hash) { return passes.get(hash) || null; },
    async lastEvent(id) { const l = events.get(id); return l && l.length ? l[l.length - 1] : null; },
    async appendEvent(e) { const l = events.get(e.room) || []; if (l.length && l[l.length - 1].seq + 1 !== e.seq) throw new Error('ledger out of order'); l.push(structuredClone(e)); events.set(e.room, l); },
    // R415 · side documents kept apart from the room (a venue's folded state changes every few seconds and must not fight the room's own writes)
    async getDoc(roomId, kind) { const d = docs.get(roomId + '|' + kind); return d ? structuredClone(d) : null; },
    async putDoc(roomId, kind, doc) { docs.set(roomId + '|' + kind, structuredClone(doc)); },
    async events(id, after = 0, limit = 500) { return (events.get(id) || []).filter(e => e.seq > after).slice(0, limit); }
  };
}
