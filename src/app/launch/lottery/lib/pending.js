// Single source of truth for the lottery's pending-draw localStorage bucket prefix,
// shared by the buy page (issue.js) and my-tickets (tickets.jsx) so the two can never
// drift. Mirrors scratchcard's exported STORAGE_PREFIX.
export const LOTTERY_PREFIX = 'lottery:pending:';
