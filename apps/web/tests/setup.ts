/* jsdom does not have these. Give the library enough of a browser to mount in. */
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || RO;
(globalThis as any).IntersectionObserver = (globalThis as any).IntersectionObserver || class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
if (!window.matchMedia) (window as any).matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false });
if (!globalThis.requestAnimationFrame) { (globalThis as any).requestAnimationFrame = (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16) as unknown as number; (globalThis as any).cancelAnimationFrame = (id: number) => clearTimeout(id); }
/* a 2D context that accepts every call and returns something harmless */
const ctx2d = () => new Proxy({ canvas: null as any }, {
  get(t: any, k: string) {
    if (k in t) return t[k];
    if (k === 'measureText') return (s: string) => ({ width: String(s).length * 6 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
    return () => {};
  },
  set(t: any, k: string, v: unknown) { t[k] = v; return true; },
});
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) { const c = ctx2d(); (c as any).canvas = this; return c; } as any;
HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
(window.HTMLMediaElement.prototype as any).play = function () { return Promise.resolve(); };
(window.HTMLMediaElement.prototype as any).pause = function () {};
(window.HTMLMediaElement.prototype as any).load = function () {};
if (!(Element.prototype as any).scrollTo) (Element.prototype as any).scrollTo = function () {};
if (!(Element.prototype as any).scrollIntoView) (Element.prototype as any).scrollIntoView = function () {};
if (!(Element.prototype as any).setPointerCapture) { (Element.prototype as any).setPointerCapture = function () {}; (Element.prototype as any).releasePointerCapture = function () {}; }
(navigator as any).vibrate = (navigator as any).vibrate || (() => false);

afterEach(() => cleanup());
