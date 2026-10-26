// The targets the admin area measures against. Change them here: they are read as they are, no setting to add anywhere.
// They are shown quietly on Home (a small tracker) and never on a card.
export const GOALS = {
  /** the number of people we aim to have … */
  users: 1_000_000,
  /** … by this date (YYYY-MM-DD, UTC) */
  by: '2027-04-26',
} as const;
