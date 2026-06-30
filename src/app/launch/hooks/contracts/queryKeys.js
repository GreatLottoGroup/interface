/**
 * Centralized queryKey factory for contract reads (cache-contract-reads-react-query, design D3).
 *
 * One stable key shape — `['contract-read', chainId, address, functionName, normArgs]` — is
 * shared by both callers so that cache hits and invalidation line up:
 *   - reads (display + flow) via queryClient.fetchQuery (design D1 unified on fetchQuery;
 *     useReadContract was considered but dropped — same cache, same staleTime, no upside here)
 *   - write-success invalidation via queryClient.invalidateQueries (prefix match)
 *
 * Because React Query compares keys structurally (deep equality), the same logical read MUST
 * serialize to the same array at every call site. Two pitfalls handled here:
 *   - bigint args: structurally comparable, but a literal `1n` and the string "1" are NOT equal.
 *     We normalize every arg to a string so callers that pass `5` vs `5n` for the same tokenId
 *     still collide on one cache entry.
 *   - case-variant addresses: lowercased so a checksummed and non-checksummed address match.
 */

const PREFIX = 'contract-read'

function normArg(a) {
    if (a == null) return null
    if (typeof a === 'bigint') return a.toString()
    if (typeof a === 'number') return String(a)
    if (typeof a === 'string') return a
    if (typeof a === 'boolean') return a ? 'true' : 'false'
    // arrays / structs passed as args — recurse so nested bigints normalize too
    if (Array.isArray(a)) return a.map(normArg)
    if (typeof a === 'object') {
        const out = {}
        for (const k of Object.keys(a).sort()) out[k] = normArg(a[k])
        return out
    }
    return String(a)
}

/**
 * Build a stable queryKey for a single contract read.
 * @param {{ chainId?: number|string, address?: string, functionName: string, args?: any[] }} p
 * @returns {Array} structurally-stable key
 */
export function readKey({ chainId, address, functionName, args = [] }) {
    return [
        PREFIX,
        chainId == null ? null : String(chainId),
        address ? String(address).toLowerCase() : null,
        functionName,
        (args ?? []).map(normArg),
    ]
}

/**
 * Build a PREFIX key for invalidation that matches every read of `functionName` on `address`
 * regardless of args (React Query treats a shorter key as a prefix match). Use this when a write
 * affects a family of reads — e.g. a list/overview keyed by many tokenIds.
 * @param {{ chainId?: number|string, address?: string, functionName?: string }} p
 */
export function readKeyPrefix({ chainId, address, functionName }) {
    const k = [PREFIX, chainId == null ? null : String(chainId)]
    if (address) k.push(String(address).toLowerCase())
    if (functionName != null) {
        if (!address) throw new Error('readKeyPrefix: functionName requires address')
        k.push(functionName)
    }
    return k
}
