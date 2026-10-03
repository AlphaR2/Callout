LAYOUT = """()=>{ const vis = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0;
  const R = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const named = { bell: '#v7Doors', desk: '#ppDesk', timeline: '#pdTl .track', bottombar: '#pdDock', stage: '#hotzone', rail: '#v7Rail', take: '#v7Session' };
  const got = {}; for (const k in named) { const e = document.querySelector(named[k]); if (vis(e)) got[k] = R(e); }
  const hit = (a, b) => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1, over = [];
  const ks = Object.keys(got); for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = ks[i], b = ks[j]; if ((a === 'take' || b === 'take') && (a === 'rail' || b === 'rail')) continue; if (hit(got[a], got[b])) over.push(a + '×' + b); }
  const off = ks.filter(k => got[k].b > innerHeight + 1 || got[k].r > innerWidth + 1 || got[k].x < -1);
  let centre = null; const row = document.getElementById('pdRow'); if (got.stage && vis(row)) { const rr = R(row), pl = parseFloat(getComputedStyle(row).paddingLeft), pr = parseFloat(getComputedStyle(row).paddingRight); centre = Math.round((got.stage.x - rr.x - pl) - (rr.r - pr - got.stage.r)); }
  return { got, over, off, centre, scrollX: document.documentElement.scrollWidth > innerWidth + 1 }; }"""
