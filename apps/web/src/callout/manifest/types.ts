/** One entry in the component registry. The hand-off viewer and the coverage test are built from these. */
export interface ManifestEntry {
  /** Exported name, e.g. `OrderTicket`. For a logic module, the module name, e.g. `core/edge`. */
  name: string;
  /** Path under src/callout, e.g. `trade/OrderTicket.tsx`. */
  file: string;
  /** Which part of the app it belongs to. */
  section: 'Trade' | 'Live' | 'You' | 'Shared' | 'Core';
  /** view: a full screen. sheet: a bottom sheet. component: a piece of a screen. primitive: a small shared piece. logic: a core/ module. */
  kind: 'view' | 'sheet' | 'component' | 'primitive' | 'logic';
  /** Short human title, e.g. "Order ticket". */
  title: string;
  /** One or two sentences: what it is and what the person can do with it. */
  what: string;
  /** Prototype functions it was ported from, e.g. `['tkPaint', 'renderTicket']`. */
  from: string[];
  /** CSS selectors of its root element(s) in the prototype and in the port, e.g. `['#shTicket']`. */
  selectors: string[];
  /** Inventory ids (see /home/claude/handoff/inventory/inventory.json) that this entry covers. */
  inventory: string[];
  /** Named states worth showing, e.g. `['order', 'filled', 'record', 'edit']`. */
  states?: string[];
  /** Bus events it re-renders on. */
  events?: string[];
  /** Data types it reads (names from types/). */
  data?: string[];
  /** Where it shows: phone, desktop or both. */
  shows?: 'phone' | 'desktop' | 'both';
  /** Other library components it renders. */
  uses?: string[];
}
