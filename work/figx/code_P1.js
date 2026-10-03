const B64="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";function _c(r,o,n){if(null==r)return"";var e,t,i,s={},u={},a="",p="",c="",l=2,f=3,h=2,d=[],m=0,v=0;for(i=0;i<r.length;i+=1)if(a=r.charAt(i),Object.prototype.hasOwnProperty.call(s,a)||(s[a]=f++,u[a]=!0),p=c+a,Object.prototype.hasOwnProperty.call(s,p))c=p;else{if(Object.prototype.hasOwnProperty.call(u,c)){if(c.charCodeAt(0)<256){for(e=0;e<h;e++)m<<=1,v==o-1?(v=0,d.push(n(m)),m=0):v++;for(t=c.charCodeAt(0),e=0;e<8;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1}else{for(t=1,e=0;e<h;e++)m=m<<1|t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t=0;for(t=c.charCodeAt(0),e=0;e<16;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1}0==--l&&(l=Math.pow(2,h),h++),delete u[c]}else for(t=s[c],e=0;e<h;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1;0==--l&&(l=Math.pow(2,h),h++),s[p]=f++,c=String(a)}if(""!==c){if(Object.prototype.hasOwnProperty.call(u,c)){if(c.charCodeAt(0)<256){for(e=0;e<h;e++)m<<=1,v==o-1?(v=0,d.push(n(m)),m=0):v++;for(t=c.charCodeAt(0),e=0;e<8;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1}else{for(t=1,e=0;e<h;e++)m=m<<1|t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t=0;for(t=c.charCodeAt(0),e=0;e<16;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1}0==--l&&(l=Math.pow(2,h),h++),delete u[c]}else for(t=s[c],e=0;e<h;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1;0==--l&&(l=Math.pow(2,h),h++)}for(t=2,e=0;e<h;e++)m=m<<1|1&t,v==o-1?(v=0,d.push(n(m)),m=0):v++,t>>=1;for(;;){if(m<<=1,v==o-1){d.push(n(m));break}v++}return d.join("")};const LZB=s=>{const n=_c(s,6,r=>B64.charAt(r));return n+["","===","==","="][n.length%4]};
const ids = ["45:1437", "45:1876", "45:2315", "45:1123", "45:1360"], OFF = 0, LIM = 18500; const items = []; let used = 0;
for (const id of ids) { const n = await figma.getNodeByIdAsync(id); if (!n) { items.push({ id, missing: 1 }); continue; }
  let s = await n.exportAsync({ format: 'SVG_STRING', svgOutlineText: false, svgIdAttribute: true });
  s = s.replace(/(\d+\.\d)\d+/g, '$1').replace(/>\s+</g, '><');
  const z = LZB(s);
  const ax = n.absoluteTransform[0][2], ay = n.absoluteTransform[1][2];
  const t = n.findAllWithCriteria({ types: ['TEXT'] }).map(x => [x.name, x.characters.slice(0, 60), x.textAlignHorizontal[0], Math.round(x.absoluteTransform[0][2] - ax), Math.round(x.absoluteTransform[1][2] - ay), Math.round(x.width), Math.round(x.height)]);
  const head = { id, name: n.name, parent: n.parent && n.parent.name, w: Math.round(n.width), h: Math.round(n.height), n: z.length, t };
  const room = LIM - used - JSON.stringify(head).length - 60;
  if (items.length && z.length > room) break;
  const part = z.slice(OFF, OFF + Math.max(2000, room)); items.push(Object.assign(head, { off: OFF, part })); used += part.length + JSON.stringify(head).length;
  if (OFF + part.length < z.length) break; }
return { tag: 'P1', items };

