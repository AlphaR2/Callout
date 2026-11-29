// The Callout mark, the Horn C, as vector paths on a 240×240 box (Callout brand kit v1, logo/svg/callout-mark-primary.svg):
// a volt disc, an ink disc inside it, the volt horn, and the thin ink ring at the edge. Drawn in this order.
export interface MarkPath {
  d: string;
  /** the token the shape is filled with */
  fill: 'volt' | 'ink950';
  rule: 'nonzero' | 'evenodd';
}
const disc = (r: number) => `M${120 - r} 120a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
export const MARK_PATHS: readonly MarkPath[] = [
  { d: disc(114), fill: 'volt', rule: 'nonzero' },
  { d: disc(89.6), fill: 'ink950', rule: 'nonzero' },
  {
    d: 'M100 120C100 111 106 106 114 106C134 106 150 104 164 92C178 79.5 188 64 197.3 50.4A104 104 0 0 1 197.3 189.6C188 176 178 160.5 164 148C150 136 134 134 114 134C106 134 100 129 100 120Z',
    fill: 'volt',
    rule: 'nonzero',
  },
  {
    d: 'M240 120C240 186.274 186.274 240 120 240C53.7258 240 0 186.274 0 120C0 53.7258 53.7258 0 120 0C186.274 0 240 53.7258 240 120ZM8 120C8 181.856 58.1441 232 120 232C181.856 232 232 181.856 232 120C232 58.1441 181.856 8 120 8C58.1441 8 8 58.1441 8 120Z',
    fill: 'ink950',
    rule: 'evenodd',
  },
];
