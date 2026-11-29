'use client';
import { alertBadge, openAlert } from '../core/alerts';
import { useBus } from '../react/hooks';
import { Icon } from '../ui/Icon';

/** The count on an alert button: the number of alerts still watching, or a volt `!` when one fired since the sheet was last opened. Hidden when there is nothing to show. */
function Count() {
  const b = alertBadge();
  return <b className={'n' + (b.fresh ? ' hot' : '')} hidden={b.hidden}>{b.text}</b>;
}

/**
 * The Alert button on the phone: sits beside "Trade" in the bar under the chart (`.t-bar`). Opens the alert sheet
 * and shows how many alerts are set.
 * Prototype: the `#alertBtn` element in shell.html, filled in by `paintAlertBtn()` in alerts.js; click → `openAlert()`.
 * Events: alerts.
 */
export function AlertButton() {
  useBus('alerts');
  return (
    <button className="btn ghost" id="alertBtn" aria-label="Set an alert" onClick={openAlert}>
      <span className="al-i"><Icon name="bell" size={16} /></span>Alert<Count />
    </button>
  );
}

/**
 * The Alert button on wide layouts: a small pill in the heading of the "New order" section of the Trade side
 * panel (`.ts-oh`). Opens the alert sheet and shows how many alerts are set.
 * Prototype: the `#alertBtnW` element built by `paintSide()` in ui1.js, filled in by `paintAlertBtn()`; click → `openAlert()`.
 * Events: alerts.
 */
export function AlertButtonWide() {
  useBus('alerts');
  return (
    <button className="alr-w" id="alertBtnW" aria-label="Set an alert" onClick={openAlert}>
      <Icon name="bell" size={13} />Alert<Count />
    </button>
  );
}
