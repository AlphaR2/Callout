# mk.py TAG OFF id1 id2 ... -> prints plugin code
import sys
tag, off, ids = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
LZ = open('lzc.js').read()
code = LZ + '''
const ids = %s, OFF = %d, LIM = 19300; const items = []; let used = 0, off = OFF;
for (const id of ids) { const n = await figma.getNodeByIdAsync(id); if (!n) { items.push({ id, missing: 1 }); continue; }
  let s = await n.exportAsync({ format: 'SVG_STRING', svgOutlineText: false, svgIdAttribute: true });
  s = s.replace(/(\\d+\\.\\d)\\d+/g, '$1').replace(/>\\s+</g, '><');
  const z = LZB(s);
  const ax = n.absoluteTransform[0][2], ay = n.absoluteTransform[1][2];
  const t = n.findAllWithCriteria({ types: ['TEXT'] }).map(x => [x.name, x.characters.slice(0, 60), x.textAlignHorizontal[0], Math.round(x.absoluteTransform[0][2] - ax), Math.round(x.absoluteTransform[1][2] - ay), Math.round(x.width), Math.round(x.height)]);
  const head = { id, name: n.name, parent: n.parent && n.parent.name, w: Math.round(n.width), h: Math.round(n.height), n: z.length, t: off ? 0 : t };
  const room = LIM - used - JSON.stringify(head).length - 60;
  if (items.length && z.length > room && room < 5000) break;
  const part = z.slice(off, off + Math.max(2000, room)); items.push(Object.assign(head, { off, part })); used += part.length + JSON.stringify(head).length;
  if (off + part.length < z.length) break; off = 0; }
return { tag: '%s', items };
''' % (repr(ids).replace("'", '"'), off, tag)
print(code)
