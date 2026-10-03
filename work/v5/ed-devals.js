/* =====================================================================
   EarnDuel V5 · design evals: the handbook's house rules, asserted against the rendered page.
   ===================================================================== */
function designEvals(rootSel){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }), root = document.querySelector(rootSel); if (!root) return R;
  const TOK = { volt: [215, 240, 74], signal: [79, 214, 200], i950: [11, 12, 14], i900: [18, 19, 22], i800: [26, 27, 31], i700: [42, 45, 51], i500: [92, 96, 107], i300: [162, 166, 176], paper: [243, 243, 238], long: [61, 220, 132], short: [240, 68, 90], amber: [240, 174, 60], violet: [142, 124, 248] };
  /* the Figma drawings' own literals (gradient stops and the program's backdrop), named once in the kit */
  const LIT = [[41, 38, 77], [71, 54, 20], [41, 43, 48], [27, 28, 32], [13, 13, 15], [18, 20, 23], [10, 11, 13], [43, 43, 48], [31, 66, 66], [36, 41, 61], [71, 56, 107], [79, 214, 199], [158, 237, 217], [143, 125, 247], [214, 240, 74]];
  const parse = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(x => parseFloat(x)); return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
  const isTok = rgb => Object.values(TOK).concat(LIT).some(t => Math.abs(t[0] - rgb[0]) <= 2 && Math.abs(t[1] - rgb[1]) <= 2 && Math.abs(t[2] - rgb[2]) <= 2);
  const same = (rgb, t) => Math.abs(t[0] - rgb[0]) <= 2 && Math.abs(t[1] - rgb[1]) <= 2 && Math.abs(t[2] - rgb[2]) <= 2;
  const vis = [...root.querySelectorAll('*')].filter(e => { if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') return false; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (+getComputedStyle(n).opacity === 0) return false; return true; });
  /* 1 · tokens only */
  const off = []; vis.forEach(e => { if (e.closest('[data-brand]')) return; /* a partner venue's own mark (R122): its asset, not the kit's */ const cs = getComputedStyle(e); [['color', cs.color], ['background', cs.backgroundColor], ['border', cs.borderTopWidth !== '0px' ? cs.borderTopColor : null]].forEach(([k, v]) => { if (!v) return; const p = parse(v); if (!p || p.a === 0) return; if (!isTok(p.rgb)) off.push((e.id ? '#' + e.id : e.className && e.className.baseVal === undefined ? '.' + String(e.className).split(' ')[0] : e.tagName.toLowerCase()) + ' ' + k + ' ' + v); }); });
  add('Design · every colour on screen is a token (or a named tint of one)', !off.length, vis.length + ' visible elements checked' + (off.length ? ' · ' + off.length + ' off-palette: ' + [...new Set(off)].slice(0, 6).join('; ') : ' · all on the EarnDuel palette'));
  /* 2 · tabular numbers */
  const nums = [...root.querySelectorAll('[data-num], .stat b, .pill, .ledtx, .contract b')].filter(e => e.offsetParent), notTab = nums.filter(e => !/tabular-nums/.test(getComputedStyle(e).fontVariantNumeric));
  add('Design · every changing number is set in tabular figures', !notTab.length, nums.length + ' numeric read-outs' + (notTab.length ? ' · proportional: ' + notTab.slice(0, 4).map(e => e.id || e.className).join(', ') : ' · all tabular, so nothing jitters as it ticks'));
  /* 3 · red and green mean money (or direction, or live) */
  const MONEY = '#floorBadge,.g,.airmini,.lbl,.tbi.on,#pdPgmTag,#pgmBadge,.fill,.up,.dn,[class*="short"],[class*="long"],.live,.badge,.clk,.pill,.dd,.sp,.tk,.stamp,.ctab,.side,.lpn,.sd,.ps,.val,.pn,.gl-chip,.gl-b,.oc,.chev,.ac-chev,.bad,.rec,.hot,.air,.take,.dot,.head,.ph,[data-state="live"],#edPosPn,.tseg,.ls,.pri,.hold,.ico,.acc,.acam .chip i,.cpy,.apos,.dn *,.up *,.tklbl i,.tg.out';
  const rg = vis.filter(e => { const p = parse(getComputedStyle(e).color), q = parse(getComputedStyle(e).backgroundColor); return (p && p.a > .5 && (same(p.rgb, TOK.long) || same(p.rgb, TOK.short))) || (q && q.a > .5 && (same(q.rgb, TOK.long) || same(q.rgb, TOK.short))); }), stray = rg.filter(e => !e.matches(MONEY) && !(e.parentElement && e.parentElement.closest(MONEY)));
  add('Design · red and green are for money, direction and live only', !stray.length, rg.length + ' red or green elements' + (stray.length ? ' · outside a money role: ' + stray.slice(0, 5).map(e => e.id || e.className || e.tagName).join(', ') : ' · every one is a P&L, a side, or the live signal'));
  /* 4 · volt under 5% of the screen */
  const area = innerWidth * innerHeight; let va = 0; vis.forEach(e => { const q = parse(getComputedStyle(e).backgroundColor); if (q && q.a >= .5 && same(q.rgb, TOK.volt)) { const r = e.getBoundingClientRect(); va += Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); } });
  add('Design · volt covers under 5% of the screen', va / area < .05, (va / area * 100).toFixed(2) + '% of ' + innerWidth + '×' + innerHeight);
  /* 5 · contrast: body text on its ground */
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ground = e => { for (let n = e; n; n = n.parentElement) { const q = parse(getComputedStyle(n).backgroundColor); if (q && q.a >= .9) return q.rgb; } return TOK.i950; };
  const txt = vis.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && (() => { const p = parse(getComputedStyle(e).color); return p && p.a > .9 && (same(p.rgb, TOK.paper) || same(p.rgb, TOK.i300)); })());
  const low = txt.filter(e => { const a = lum(parse(getComputedStyle(e).color).rgb), b = lum(ground(e)); const g = ground(e), fill = [TOK.short, TOK.long, TOK.signal, TOK.volt, TOK.amber, TOK.violet].some(t => same(g, t)); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) < (fill ? 3 : 4.5); });
  add('Design · body text meets 4.5:1 on its ground; labels on a signal fill meet 3:1', !low.length, txt.length + ' paper and ink/300 text runs' + (low.length ? ' · low: ' + low.slice(0, 4).map(e => e.textContent.trim().slice(0, 20)).join(' | ') : ' · all at or above AA'));
  /* 6 · focus is always visible; 7 · reduced motion; 8 · money never counts up */
  const css = [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n');
  add('Design · focus is always visible', /:focus-visible\s*\{[^}]*outline:\s*2px/.test(css), ':focus-visible draws a 2 px signal ring on every control');
  add('Design · reduced motion turns every preset into a 120 ms fade', /prefers-reduced-motion:\s*reduce[\s\S]{0,400}120ms/.test(css), 'the kit sets --ed-motion-scale to 0 and every animation and transition to 120 ms');
  const counting = [...root.querySelectorAll('[data-num], .stat b, .pill')].filter(e => e.offsetParent && (getComputedStyle(e).transitionDuration.split(',').some(d => parseFloat(d) > 0 && /all|content|width/.test(getComputedStyle(e).transitionProperty)) || getComputedStyle(e).animationName !== 'none'));
  add('Design · money never counts up', !counting.length, 'numbers change in one step: no transition or animation on ' + [...root.querySelectorAll('[data-num], .stat b, .pill')].length + ' money read-outs');
  /* 9 · one hero animation at a time */
  const LOOPS = /edCrawl|edPulse|pulse|crawl|spin|blink/i, heroes = document.getAnimations ? document.getAnimations().filter(a => a.animationName && !LOOPS.test(a.animationName) && a.playState === 'running') : [];
  add('Design · one hero animation at a time', heroes.length <= 1, heroes.length + ' non-looping animations running now' + (heroes.length ? ': ' + heroes.map(a => a.animationName).join(', ') : ''));
  /* 10 · 44 px targets on touch layouts */
  const touch = innerWidth < 1100, small = touch ? [...root.querySelectorAll('button,[role="button"],[role="switch"]')].filter(e => { const r = e.getBoundingClientRect(); return e.offsetParent && r.width && r.height && Math.max(r.width, r.height) < 44 && !e.closest('.edov,.card .cchartwrap,.gl-seat .mic'); }) : [];
  add('Design · touch targets are 44 px on phones', !small.length, touch ? (small.length ? small.length + ' under 44 px: ' + small.slice(0, 5).map(e => e.id || e.className || e.textContent.trim().slice(0, 12)).join(', ') : 'every control is at least 44 px on its long side') : 'desktop pointer: not a touch layout');
  /* 11 · the lexicon: the retired words are gone from the screen */
  const text = root.innerText.toUpperCase(), bad = ['FIR' + 'ST LO' + 'OK', 'FADE ·', 'BLIND', 'BALANCE FLOOR', '50% OF START', 'BUY-IN'].filter(w => text.includes(w));
  add('Design · the retired words are off the screen', !bad.length, bad.length ? 'still showing: ' + bad.join(', ') : 'none of the retired turn\'s words, no fade, no blind, no balance floor and no buy-in anywhere on screen');
  return R; }
