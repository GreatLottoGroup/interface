// Write hooks (issueScratchCard / buyScratchCard / issueTicket …) return a
// [txHash, status, meta?] tuple. useWrite swallows a failed simulate/write and returns
// [undefined, undefined], so the ACTUAL success signal is that first element (the tx hash),
// never the tuple itself — a tuple is always truthy. Callers that gate a success toast on
// `if (tx)` must therefore test the unwrapped hash, not the raw payAction/payExecute return.

/** The tx hash from a write hook's [tx, status, meta?] tuple (or the value itself if not a tuple). */
export function txHashOf(result) {
    return Array.isArray(result) ? result[0] : result;
}

/** True when the write actually produced a tx (simulate + write both succeeded). */
export function isTxSuccess(result) {
    return !!txHashOf(result);
}
