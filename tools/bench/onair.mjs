// Is the broadcast still on air? Reads the room's newest live playlist twice, 8 s apart, and says whether new segments came.
//   node tools/bench/onair.mjs <room-id> [bucket-url=http://localhost:9000/earnduel]
// Run it in the post-show lobby: the picture must keep coming until the host ends the lobby.
const [room, bucket = 'http://localhost:9000/earnduel'] = process.argv.slice(2);
if (!room) {
  console.error('usage: onair.mjs <room-id> [bucket-url]');
  process.exit(2);
}
const newest = async () => {
  const list = await (await fetch(`${bucket}/?list-type=2&prefix=${encodeURIComponent(`live/${room}/`)}`)).text();
  const stamps = [...new Set([...list.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1].split('/')[2]))].sort();
  if (!stamps.length) return null;
  const pl = await (await fetch(`${bucket}/live/${room}/${stamps.at(-1)}/live.m3u8`)).text();
  const seq = +(pl.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/)?.[1] ?? NaN);
  const n = [...pl.matchAll(/#EXTINF/g)].length;
  return { prefix: stamps.at(-1), last: seq + n, ended: pl.includes('#EXT-X-ENDLIST') };
};
const a = await newest();
if (!a) {
  console.log('FAIL  nothing under live/' + room);
  process.exit(1);
}
await new Promise((r) => setTimeout(r, 8000));
const b = await newest();
const on = !!b && !b.ended && b.last > a.last;
console.log(
  `${on ? 'PASS' : 'FAIL'}  on air: newest segment ${a.last} -> ${b?.last}${b?.ended ? ' (playlist ended)' : ''}  [${new Date().toTimeString().slice(0, 8)}]`,
);
process.exit(on ? 0 : 1);
