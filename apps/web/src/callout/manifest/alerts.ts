import type { ManifestEntry } from './types';

/** Slice L2, voice alerts: the Alert buttons on Trade, the alert sheet, and the parser and checker behind them. */
export const entries: ManifestEntry[] = [
  {
    name: 'AlertButton', file: 'trade/AlertButton.tsx', section: 'Trade', kind: 'component', title: 'Alert button (phone)',
    what: 'The Alert button beside "Trade" in the bar under the chart. Opens the alert sheet. Its badge shows how many alerts are watching, and turns into a volt "!" when one has fired since the sheet was last opened.',
    from: ['shell.html #alertBtn', 'paintAlertBtn', 'openAlert'], selectors: ['#alertBtn', '#alertBtn .al-i', '#alertBtn .n'], inventory: ['trade.alert-button'],
    states: ['no alerts (badge hidden)', 'watching (count)', 'fired since last opened (! badge, class hot)'],
    events: ['alerts'], data: ['Alert', 'AlertBadge', 'AlertSheetState'], shows: 'phone', uses: ['Icon'],
  },
  {
    name: 'AlertButtonWide', file: 'trade/AlertButton.tsx', section: 'Trade', kind: 'component', title: 'Alert button (side panel)',
    what: 'The small Alert pill in the "New order" heading of the Trade side panel on wide layouts. Opens the alert sheet and carries the same badge as the phone button.',
    from: ['paintSide (#alertBtnW)', 'paintAlertBtn', 'openAlert'], selectors: ['#alertBtnW', '.alr-w', '#alertBtnW .n'], inventory: ['trade.alert-button'],
    states: ['no alerts (badge hidden)', 'watching (count)', 'fired since last opened (! badge, class hot)'],
    events: ['alerts'], data: ['Alert', 'AlertBadge', 'AlertSheetState'], shows: 'desktop', uses: ['Icon'],
  },
  {
    name: 'AlertSheet', file: 'trade/AlertSheet.tsx', section: 'Trade', kind: 'sheet', title: 'Voice alert sheet',
    what: 'Say or type what to watch for. The words land in the transcript box as they are recognised, the line below says what Zuby understood (with where things stand now) or why it cannot be watched, and "Set alert" starts watching. Lists the alerts that are watching, each with a remove button, and the latest that happened with their outcome.',
    from: ['openAlert', 'alertList', 'alerts.js tick handler (#alNow, [data-now])'],
    selectors: ['#shAlert', '#alTx', '#alTry', '#alTry [data-ex]', '.alr-mic', '#alLv', '#alB', '#alLv2', '#alSt', '#alU', '#alNow', '#alGo', '#alList', '.alr-i', '[data-del]'],
    inventory: ['trade.alert-sheet'],
    states: ['empty (placeholder and example chips)', 'listening (button on, level meter moving, words arriving)', 'understood ("Zuby will watch")', 'not understood ("Not yet" with the reason)', 'demo transcript (microphone blocked)', 'with alerts watching', 'with alerts that happened'],
    events: ['alerts', 'tick', 'alertLevel', 'ui'], data: ['AlertSheetState', 'AlertParse', 'AlertRule', 'Alert', 'AlertListing', 'AlertOutcome'], shows: 'both',
    uses: ['Sheet', 'SheetHead', 'Icon'],
  },
  {
    name: 'core/alerts', file: 'core/alerts.ts', section: 'Core', kind: 'logic', title: 'Alerts: parser, checker and sheet session',
    what: 'Turns words into a rule (a price level, a % move, your position\'s profit, distance to liquidation, a caller\'s call closing, Zuby\'s read flipping, the callers\' lean flipping), checks every rule on each market tick and on position and call events, and fires each alert once: an outcome written from the market at that moment, posted as a notification with "Trade" and "Hear the top call" buttons. Also holds the alert sheet\'s session (ALR): transcript, parsed rule, recorder, level meter values, the two-second silence auto-stop and the demo transcript used when the microphone is blocked.',
    from: ['ALCOIN', 'ALSTOP', 'alNum', 'alWho', 'alPx', 'alZuby', 'alertParse', 'alertLabel', 'alertNow', 'alertHit', 'alertOut', 'alertFire', 'alertCheck', 'alertAdd', 'ALERTS', 'alNice', 'ALID', 'ALR', 'ALSEEN', 'openAlert', 'alertList', 'paintAlertBtn'],
    selectors: [], inventory: ['trade.alert-button', 'trade.alert-sheet'],
    states: ['alert on', 'alert fired'],
    events: ['alerts', 'alertLevel', 'tick', 'callClosed', 'pos', 'sheetsWillClose', 'post', 'toast'],
    data: ['AlertKind', 'AlertRule', 'AlertParse', 'AlertParseFail', 'Alert', 'AlertOutcome', 'AlertListing', 'AlertBadge', 'AlertSheetState'],
  },
];
