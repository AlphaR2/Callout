// The report of a bench run (`pnpm bench`), built only from the files in the run folder, so `pnpm bench --report <dir>` can
// write it again from a saved run:
//   egress.log    the recorder's log (one line per event: request received, egress_active, egress_failed, ...)
//   livekit.log   LiveKit's participant and camera events (who published video, who left): what changed the recorder's load
//   dev.log       the server's log (Go live requests, and its own warnings by room)
//   stats.csv     container CPU and memory every 2 s
//   playback.json what the viewers' players reported
//   run.json      when the run started and ended, which recorder job is which room
// One section per show (room). A show is one or more recorder attempts: a failed start is an attempt, not a show.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { listAll } from './bucket.mjs';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const rows = (f) => read(f).split('\n');
const r1 = (n) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 10) / 10);
const r2 = (n) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 100) / 100);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const quantile = (xs, p) =>
  xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))] : null;
/** MB per minute: the least-squares line through (ms, MiB) */
function slope(pts) {
  if (pts.length < 10) return null;
  const mx = mean(pts.map((p) => p.t / 60_000)),
    my = mean(pts.map((p) => p.mem));
  let num = 0,
    den = 0;
  for (const p of pts) {
    num += (p.t / 60_000 - mx) * (p.mem - my);
    den += (p.t / 60_000 - mx) ** 2;
  }
  return den ? num / den : null;
}

/* ---------------- parsing ---------------- */

/** the recorder's attempts: each `request received` is one try, with what became of it */
export function recorderEvents(dir) {
  const attempts = new Map();
  const highCpu = [];
  let errors = 0;
  for (const l of rows(join(dir, 'egress.log'))) {
    const f = l.split('\t');
    if (f.length < 5) continue;
    const t = Date.parse(f[0]);
    if (!Number.isFinite(t)) continue;
    const msg = f[4];
    if (f[1] === 'ERROR') errors++;
    if (msg === 'high cpu usage') highCpu.push(t);
    const id = f[5]?.match(/"egressID":\s*"(EG_[A-Za-z0-9]+)"/)?.[1];
    if (!id) continue;
    if (!attempts.has(id)) attempts.set(id, { id });
    const a = attempts.get(id);
    if (msg === 'request received') a.requestedAt ??= t;
    else if (msg === 'egress_active') a.activeAt = t;
    else if (msg === 'egress_ending') a.endingAt = t;
    else if (msg === 'egress_complete') a.completeAt = t;
    else if (msg === 'egress_failed') {
      a.failedAt = t;
      a.error = f[5].match(/"error":\s*"([^"]*)"/)?.[1] || a.error || 'failed';
    }
  }
  return {
    attempts: [...attempts.values()].sort((a, b) => (a.requestedAt ?? 0) - (b.requestedAt ?? 0)),
    highCpu,
    errors,
  };
}

/** the host's accepted Go live / Start requests (doors or broadcast) and the server's own warnings, from the server's log */
export function serverEvents(dir) {
  const asked = new Map();
  const starts = [];
  const warnings = [];
  for (const l of rows(join(dir, 'dev.log'))) {
    const i = l.indexOf('{');
    if (i < 0) continue;
    let j;
    try {
      j = JSON.parse(l.slice(i));
    } catch {
      continue;
    }
    if (j.msg === 'incoming request' && j.req?.method === 'POST') {
      const m = j.req.url?.match(/^\/v1\/rooms\/(rm_[a-z0-9]+)\/(doors|broadcast)$/);
      if (m) asked.set(j.reqId, { at: j.time, room: m[1], kind: m[2] });
    } else if (j.msg === 'request completed' && asked.has(j.reqId)) {
      const a = asked.get(j.reqId);
      asked.delete(j.reqId);
      if ((j.res?.statusCode ?? j.statusCode ?? 0) < 300) starts.push(a);
    } else if (j.level >= 40 && j.msg) warnings.push({ at: j.time, room: j.room ?? null, msg: j.msg });
  }
  return { starts, warnings };
}

/** who was publishing video, over time (from LiveKit's log): the set changes when a camera comes or someone leaves */
export function publisherTimeline(dir, room) {
  const set = new Set();
  const out = [];
  for (const l of rows(join(dir, 'livekit.log'))) {
    const f = l.split('\t');
    if (f.length < 6) continue;
    const t = Date.parse(f[0]);
    const j = f[5];
    if (!j.includes(`"room": "${room}"`)) continue;
    const who = j.match(/"participant": "([^"]*)"/)?.[1];
    if (!who || who.startsWith('EG_')) continue;
    if (f[4] === 'mediaTrack published' && j.includes('"kind": "video"') && !set.has(who)) {
      set.add(who);
      out.push({ t, set: [...set].sort() });
    } else if (f[4] === 'participant closing' && set.delete(who)) out.push({ t, set: [...set].sort() });
  }
  return out;
}

/* ---------------- one show ---------------- */

function show(dir, room, attempts, starts, stats, events, playback, runEnd, bucket) {
  const sorted = attempts.sort((a, b) => (a.requestedAt ?? 0) - (b.requestedAt ?? 0));
  const onAir = sorted.filter((a) => a.activeAt);
  const endOf = (a) => a.completeAt ?? a.failedAt ?? a.endingAt ?? runEnd;
  const first = onAir[0];
  const out = {
    room,
    attempts: sorted.map((a) => ({
      id: a.id,
      result: a.activeAt ? 'on air' : a.failedAt ? 'failed' : 'no result',
      error: a.activeAt ? undefined : (a.error ?? null),
      requestToOnAirSec: a.activeAt && a.requestedAt ? r1((a.activeAt - a.requestedAt) / 1000) : undefined,
    })),
    failedStarts: sorted.filter((a) => !a.activeAt).length,
  };
  const mine = starts.filter((s) => s.room === room);
  if (first) {
    const before = mine.filter((s) => s.at <= first.activeAt);
    out.goLiveToOnAirSec = before.length ? r1((first.activeAt - before[0].at) / 1000) : null;
    out.lastPressToOnAirSec = before.length ? r1((first.activeAt - before.at(-1).at) / 1000) : null;
    out.presses = before.length;
  }
  if (!onAir.length) return out;
  const last = onAir.at(-1);
  const end = endOf(last);
  out.minutes = r1(onAir.reduce((m, a) => m + (endOf(a) - a.activeAt), 0) / 60_000);
  out.ended = last.completeAt
    ? 'complete'
    : last.failedAt
      ? 'failed while on air'
      : last.endingAt
        ? 'the recorder was still finishing when the run stopped'
        : 'still on air when the run stopped (end the show, then Ctrl-C, for the MP4)';

  /* recorder load and memory, while on air, by phase: a phase is a stretch with the same cameras publishing */
  const inWindow = (t) => onAir.some((a) => t >= a.activeAt && t <= endOf(a));
  const mine_ = stats.filter((r) => /egress/.test(r.name) && inWindow(r.t));
  const hasLog = existsSync(join(dir, 'livekit.log'));
  const full = hasLog ? publisherTimeline(dir, room) : [];
  const tl = full.filter((e) => e.t > first.activeAt && e.t < end);
  /* changes closer than 15 s apart are one change (two cameras joining together) */
  const cuts = [];
  for (const e of tl) {
    if (!cuts.length || e.t - cuts.at(-1).t > 15_000) cuts.push(e);
    else cuts[cuts.length - 1] = { ...cuts.at(-1), set: e.set };
  }
  const names = (set) =>
    set.length ? `${set.length} camera${set.length > 1 ? 's' : ''} (${set.join(', ')})` : 'no cameras';
  const startSet = full.filter((e) => e.t <= first.activeAt).at(-1)?.set ?? [];
  const bounds = [
    { t: first.activeAt, label: hasLog ? names(startSet) : 'the whole show' },
    ...cuts.map((c) => ({ t: c.t, label: names(c.set) })),
    { t: end, label: null },
  ];
  out.phases = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const [a, b] = [bounds[i], bounds[i + 1]];
    const ps = mine_.filter((r) => r.t >= a.t && r.t < b.t);
    if (ps.length < 3) continue;
    const settle = i === 0 ? 60_000 : 30_000;
    const steady = ps.filter((r) => r.t >= a.t + settle).map((r) => ({ t: r.t - a.t, mem: r.mem }));
    const sec = (b.t - a.t) / 1000;
    out.phases.push({
      from: new Date(a.t).toISOString().slice(11, 19),
      what: a.label,
      sec: Math.round(sec),
      cpuCores: {
        mean: r1(mean(ps.map((r) => r.cpu)) / 100),
        p95: r1(
          quantile(
            ps.map((r) => r.cpu),
            0.95,
          ) / 100,
        ),
        max: r1(Math.max(...ps.map((r) => r.cpu)) / 100),
      },
      memMiB: { start: Math.round(ps[0].mem), end: Math.round(ps.at(-1).mem) },
      memMBperMin: sec >= 120 ? r1(slope(steady)) : null,
    });
  }
  const steadyPhase = [...out.phases].filter((p) => p.memMBperMin != null).sort((a, b) => b.sec - a.sec)[0];
  out.memTrend = steadyPhase
    ? {
        mbPerMin: steadyPhase.memMBperMin,
        over: `the ${Math.round((steadyPhase.sec / 60) * 10) / 10}-minute stretch from ${steadyPhase.from}`,
      }
    : null;
  out.cpuCores = mine_.length
    ? {
        mean: r1(mean(mine_.map((r) => r.cpu)) / 100),
        p95: r1(
          quantile(
            mine_.map((r) => r.cpu),
            0.95,
          ) / 100,
        ),
        max: r1(Math.max(...mine_.map((r) => r.cpu)) / 100),
      }
    : null;
  out.memGB = mine_.length ? { max: r2(Math.max(...mine_.map((r) => r.mem)) / 1024) } : null;
  out.highCpuWarnings = events.highCpu.filter(inWindow).length;

  /* the viewers, by the minute windows this room had */
  const pb = [...(playback?.windows ?? []), ...(playback?.now ?? [])].filter((w) => w.room === room);
  out.viewers = pb.length
    ? {
        samples: pb.reduce((a, w) => a + w.samples, 0),
        delayP50: r1(
          quantile(
            pb.map((w) => w.p50),
            0.5,
          ),
        ),
        delayWorstP95: r1(Math.max(...pb.map((w) => w.p95))),
        byStreamClock: `${pb.reduce((a, w) => a + (w.clockSamples ?? 0), 0)}/${pb.reduce((a, w) => a + w.samples, 0)}`,
        edgeP50: r1(
          quantile(
            pb.flatMap((w) => (w.edge ? [w.edge.p50] : [])),
            0.5,
          ),
        ),
        glassP50: r1(
          quantile(
            pb.flatMap((w) => (w.glass ? [w.glass.p50] : [])),
            0.5,
          ),
        ),
        stalls: pb.reduce((a, w) => a + w.stalls, 0),
        /* null for a run from before the server reported it (its stall counts also included hidden tabs) */
        stallSec: pb.some((w) => w.stallSec != null) ? r1(pb.reduce((a, w) => a + (w.stallSec ?? 0), 0)) : null,
      }
    : null;
  out.recordings = bucket.recordings;
  const onAirSec = onAir.reduce((m, a) => m + (endOf(a) - a.activeAt), 0) / 1000;
  if (bucket.recordings.length === 1 && onAirSec > 30)
    out.recordings[0] = { ...out.recordings[0], avgMbps: r2((bucket.recordings[0].mb * 8) / onAirSec) };
  out.archives = bucket.archives;
  return out;
}

/* ---------------- the report ---------------- */

export async function analyze(dir, meta) {
  const events = recorderEvents(dir);
  const server = serverEvents(dir);
  const stats = rows(join(dir, 'stats.csv'))
    .slice(1)
    .filter(Boolean)
    .map((l) => {
      const [t, name, cpu, mem] = l.split(',');
      return { t: Date.parse(t), name, cpu: Number(cpu), mem: Number(mem) };
    });
  const runEnd = meta.endedAt ?? stats.at(-1)?.t ?? Date.now();
  const playback = existsSync(join(dir, 'playback.json')) ? JSON.parse(read(join(dir, 'playback.json'))) : null;

  /* which room each recorder try was for: the recorder's own health page named the ones it ran for a while; for a try that
     failed in a second, the room of the latest accepted Go live/Start request just before it */
  const roomOf = (a) => {
    const known = meta.egress?.[a.id]?.room;
    if (known && known !== '?') return known;
    const near = server.starts
      .filter((s) => a.requestedAt && s.at <= a.requestedAt + 1500 && a.requestedAt - s.at < 30_000)
      .at(-1);
    if (near) return near.room;
    /* a try that failed in a second and left no trace of its room: if the whole run was about one room, it was that one */
    const seenRooms = new Set(
      Object.values(meta.egress ?? {})
        .map((e) => e.room)
        .filter((r) => r && r !== '?'),
    );
    return seenRooms.size === 1 ? [...seenRooms][0] : '?';
  };
  const byRoom = new Map();
  for (const a of events.attempts) {
    const room = roomOf(a);
    byRoom.set(room, [...(byRoom.get(room) ?? []), a]);
  }

  const shows = [];
  for (const [room, attempts] of byRoom) {
    const bucket = { recordings: [], archives: [] };
    if (room !== '?') {
      try {
        bucket.recordings = (await listAll(`recordings/${room}/`))
          .filter((o) => o.key.endsWith('.mp4'))
          .map((o) => ({ key: o.key, mb: Math.round(o.size / 1e5) / 10 }));
      } catch {
        /* the bucket cannot be listed (down, or no keys given for a real bucket) */
      }
    }
    const s = show(dir, room, attempts, server.starts, stats, events, playback, runEnd, bucket);
    if (s.minutes && room !== '?') {
      try {
        execFileSync('node', ['tools/bench/measure-output.mjs', room], { stdio: 'ignore' });
      } catch {
        /* the gate failing still writes its file */
      }
      const f = join('bench-results', `output-${room}.json`);
      if (existsSync(f)) {
        const o = JSON.parse(read(f));
        writeFileSync(join(dir, `output-${room}.json`), JSON.stringify(o, null, 2));
        s.output = {
          gate: o.gate,
          segments: o.segments,
          meanKbps: o.meanKbps,
          p95Kbps: o.p95Kbps,
          peakKbps: o.peakKbps,
          keyframeGapSec: o.keyframeGapSec,
        };
        s.lateUploads = { of: o.segments, late: o.lateUploads ?? [] };
      }
    }
    /* the server's warnings for this show, by room (the log may hold others: records left by earlier runs) */
    s.serverWarnings = server.warnings.filter((w) => w.room === room).map((w) => w.msg);
    shows.push(s);
  }
  const rooms = new Set(shows.map((s) => s.room));
  const others = {};
  for (const name of [...new Set(stats.map((r) => r.name))].filter((n) => !/egress/.test(n))) {
    const v = stats.filter((r) => r.name === name);
    others[name] = {
      cpuCoresMax: r1(Math.max(...v.map((r) => r.cpu)) / 100),
      memMBMax: Math.round(Math.max(...v.map((r) => r.mem))),
    };
  }
  return {
    dir,
    startedAt: new Date(meta.startedAt).toISOString(),
    dockerCpus: meta.cores,
    shows,
    others,
    recorder: { errorLines: events.errors, highCpuWarnings: events.highCpu.length },
    notFromThisRun: server.warnings
      .filter((w) => !w.room || !rooms.has(w.room))
      .map((w) => ({ at: new Date(w.at).toISOString().slice(11, 19), room: w.room, msg: w.msg })),
  };
}

export function render(rep) {
  const md = [
    `# Broadcast bench · ${rep.startedAt}`,
    '',
    `Docker CPUs: ${rep.dockerCpus ?? '?'} · folder: \`${rep.dir}\``,
    '',
  ];
  if (!rep.shows.length)
    md.push('No broadcast was seen. Press Go live in the host console while `pnpm bench` runs.', '');
  for (const s of rep.shows) {
    md.push(`## ${s.room}`, '');
    const tries = s.attempts.map(
      (a) =>
        `${a.id.slice(0, 11)} ${a.result}${a.error ? ` (${a.error})` : ''}${a.requestToOnAirSec != null ? ` in ${a.requestToOnAirSec} s` : ''}`,
    );
    md.push(
      `- Recorder tries: ${s.attempts.length}${s.failedStarts ? ` (${s.failedStarts} failed to start)` : ''}: ${tries.join('; ')}`,
    );
    if (s.goLiveToOnAirSec != null)
      md.push(
        `- Go live to on air: ${s.goLiveToOnAirSec} s${s.presses > 1 ? ` (${s.presses} presses; the last press to on air: ${s.lastPressToOnAirSec} s)` : ''}`,
      );
    if (!s.minutes) {
      md.push('- Never went on air.', '');
      continue;
    }
    md.push(`- ${s.minutes} min on air, ended: ${s.ended}`);
    if (s.output) {
      md.push(
        `- Output (whole show, ${s.output.segments} segments): ${Object.entries(s.output.gate)
          .map(([k, v]) => `${v ? 'PASS' : 'FAIL'} ${k}`)
          .join(', ')}`,
        `- Bitrate: average ${s.output.meanKbps} kbps, p95 segment ${s.output.p95Kbps}, busiest segment ${s.output.peakKbps}; keyframe gap ${s.output.keyframeGapSec} s`,
      );
      const late = s.lateUploads?.late ?? [];
      md.push(
        late.length
          ? `- **Late segment uploads: ${late.length} of ${s.lateUploads.of}**, worst ${Math.max(...late.map((l) => l.lateSec))} s (${late.map((l) => `seg ${l.n} +${l.lateSec} s at ${new Date(l.at).toISOString().slice(11, 19)}`).join('; ')}). A viewer at the live edge may freeze for about that long.`
          : `- Late segment uploads: none (${s.lateUploads?.of ?? '?'} segments)`,
      );
    }
    if (s.cpuCores)
      md.push(
        `- Recorder CPU (cores), whole show: mean ${s.cpuCores.mean}, p95 ${s.cpuCores.p95}, max ${s.cpuCores.max}${s.highCpuWarnings ? `; "high cpu" warnings: ${s.highCpuWarnings}` : ''}; memory peak ${s.memGB.max} GB`,
      );
    md.push(
      `- Memory trend: ${s.memTrend ? `${s.memTrend.mbPerMin} MB/min over ${s.memTrend.over}` : 'not measured (needs 2+ minutes with the same cameras)'}`,
    );
    if (s.phases.length > 1 || s.phases[0]?.what !== 'the whole show') {
      md.push(
        '',
        '| from (UTC) | what was publishing | min | CPU mean / p95 / max | memory MiB | MB/min |',
        '| --- | --- | ---: | --- | --- | ---: |',
      );
      for (const p of s.phases)
        md.push(
          `| ${p.from} | ${p.what} | ${(p.sec / 60).toFixed(1)} | ${p.cpuCores.mean} / ${p.cpuCores.p95} / ${p.cpuCores.max} | ${p.memMiB.start} → ${p.memMiB.end} | ${p.memMBperMin ?? '-'} |`,
        );
      md.push('');
    }
    md.push(
      s.viewers
        ? `- Viewers: delay p50 ${s.viewers.delayP50} s, worst p95 ${s.viewers.delayWorstP95} s (stream clock: ${s.viewers.byStreamClock} samples); playlist edge p50 ${s.viewers.edgeP50 ?? '-'} s; glass to glass p50 ${s.viewers.glassP50 ?? '-'} s; stalls ${s.viewers.stalls}${s.viewers.stallSec != null ? ` (${s.viewers.stallSec} s, visible tab only)` : ' (an older run: hidden tabs counted too)'}. The recorder's own share (glass minus edge): ${s.viewers.glassP50 != null && s.viewers.edgeP50 != null ? r1(s.viewers.glassP50 - s.viewers.edgeP50) + ' s' : '-'}`
        : '- Viewers: no samples (a visible watch tab, playing for 15+ s, while on air)',
    );
    md.push(
      `- Recordings: ${s.recordings.length ? s.recordings.map((r) => `${r.key} (${r.mb} MB${r.avgMbps ? `, ${r.avgMbps} Mbps average` : ''})`).join(', ') : s.ended === 'complete' ? 'no MP4 in the bucket' : 'no MP4 yet (it is written when the show ends)'}`,
    );
    if (s.serverWarnings.length)
      md.push(`- Server warnings for this show: ${[...new Set(s.serverWarnings)].join('; ')}`);
    md.push('');
  }
  md.push('## Other containers', '');
  for (const [n, v] of Object.entries(rep.others)) md.push(`- ${n}: max ${v.cpuCoresMax} cores, ${v.memMBMax} MB`);
  md.push(
    '',
    '## Recorder log',
    '',
    `- error lines: ${rep.recorder.errorLines}`,
    `- "high cpu" warnings (whole run): ${rep.recorder.highCpuWarnings}`,
  );
  if (rep.notFromThisRun.length)
    md.push(
      '',
      '## Server warnings not about these shows',
      '',
      ...rep.notFromThisRun.map((w) => `- ${w.at} ${w.room ?? '(no room)'}: ${w.msg}`),
    );
  md.push('');
  return md.join('\n');
}
