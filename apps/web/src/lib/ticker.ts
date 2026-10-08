// A steady clock that a hidden tab does not slow down. Timers on a page's main thread are cut to about once a second when
// its tab is in the background; a Web Worker's timer is not. V7 (R220) ran its recording and its picture on one such worker
// clock for this reason: a host who trades in another window must not record a slideshow.
export function workerTicker(fps: number, fn: () => void): () => void {
  const ms = 1000 / fps;
  try {
    const src = `let t=null,next=0;onmessage=e=>{if(e.data==="go"){next=performance.now();const s=()=>{next+=${ms};postMessage(0);t=setTimeout(s,Math.max(0,next-performance.now()))};s()}else{clearTimeout(t)}}`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = () => fn();
    w.postMessage('go');
    return () => {
      try {
        w.postMessage('stop');
        w.terminate();
      } finally {
        URL.revokeObjectURL(url);
      }
    };
  } catch {
    const t = setInterval(fn, ms);
    return () => clearInterval(t);
  }
}
