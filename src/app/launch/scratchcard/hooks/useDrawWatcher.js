'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount, useChainId, useConfig } from 'wagmi';
import { getLogs, readContract } from '@wagmi/core';
import { parseAbiItem } from 'viem';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';

import IEntropyV2ABI from '@/abi/IEntropyV2.json';

import {
    addPendingDraw,
    classifyDrawState,
    readPendingDraws,
    removePendingDraw,
} from '@/launch/scratchcard/lib/pendingDraws';

const DEFAULT_POLL_MS = 5_000;
const ENTROPY_TIMEOUT_FALLBACK_S = 3_600; // matches contract default

// Pyth EntropyStatusConstants — kept in sync with EntropyStatusConstants.sol
const CALLBACK_NOT_NECESSARY = 0;
const CALLBACK_NOT_STARTED   = 1;
const CALLBACK_IN_PROGRESS   = 2;
const CALLBACK_FAILED        = 3;

const evtDrawn        = parseAbiItem('event ScratchCardDrawn(uint256 indexed tokenId, address indexed owner, uint256 quantity, uint256 bonus)');
const evtCallbackFail = parseAbiItem('event ScratchCardDrawCallbackFailed(uint64 indexed sequenceNumber, uint256 indexed tokenId, address indexed owner, uint128 paidFee)');
const evtTimedOut     = parseAbiItem('event ScratchCardDrawTimedOut(uint64 indexed sequenceNumber, uint256 indexed tokenId, address indexed owner, uint128 paidFee)');

/**
 * Watch the user's pending Pyth Entropy draw requests.
 *
 * Status taxonomy:
 *   - 'pending'              : on-chain entry exists, not past timeout, Pyth callback not failed
 *   - 'failed-claimable'     : Pyth callbackStatus == CALLBACK_FAILED, on-chain entry still exists → user can claimFailedDraw
 *   - 'timed-out-claimable'  : on-chain entry exists, past requestedAt + entropyTimeout → user can claimTimedOutDraw
 *   - 'drawn'                : entry deleted by callback, ScratchCardDrawn event matched
 *   - 'failed-claimed'       : entry deleted by claimFailedDraw, ScratchCardDrawCallbackFailed event matched
 *   - 'timed-out-claimed'    : entry deleted by claimTimedOutDraw, ScratchCardDrawTimedOut event matched
 *   - 'unknown'              : transient race window; keep polling
 */
export default function useDrawWatcher({ pollMs = DEFAULT_POLL_MS, enabled = true } = {}) {
    const config = useConfig();
    const { address } = useAccount();
    const chainId = useChainId();
    const { ScratchCardContractAddress, entropyAddress, entropyProvider } = useAddress();
    const { pendingDraw, entropyTimeout } = useScratchCard();

    const [entries, setEntries] = useState([]);            // PendingDrawEntry[]
    const [statuses, setStatuses] = useState({});          // seq → DrawStatus
    const [timeoutS, setTimeoutS] = useState(ENTROPY_TIMEOUT_FALLBACK_S);

    // Hold latest unstable closures in refs so the polling effect doesn't restart
    // on every parent render. useScratchCard returns fresh function refs each call;
    // we want to capture the latest one without re-scheduling setInterval.
    const pendingDrawRef    = useRef(pendingDraw);
    const entropyTimeoutRef = useRef(entropyTimeout);
    useEffect(() => { pendingDrawRef.current = pendingDraw; }, [pendingDraw]);
    useEffect(() => { entropyTimeoutRef.current = entropyTimeout; }, [entropyTimeout]);

    const aliveRef    = useRef(true);
    const pollingRef  = useRef(false);
    // Mirror current entries for the timer callback so the effect dep array stays narrow.
    const entriesRef  = useRef(entries);
    useEffect(() => { entriesRef.current = entries; }, [entries]);

    const reload = useCallback(() => {
        setEntries(readPendingDraws(chainId, address));
    }, [chainId, address]);

    useEffect(() => { reload(); }, [reload]);

    // Cache contract entropyTimeout once per (chain × contract). Fallback 1h.
    useEffect(() => {
        let cancelled = false;
        if (!enabled || !ScratchCardContractAddress) return;
        (async () => {
            try {
                const t = await entropyTimeoutRef.current();
                if (!cancelled && t != null) setTimeoutS(Number(t));
            } catch { /* keep fallback */ }
        })();
        return () => { cancelled = true; };
    }, [enabled, ScratchCardContractAddress, chainId]);

    const addPending = useCallback((entry) => {
        if (!chainId || !address) return;
        const next = addPendingDraw(chainId, address, entry);
        setEntries(next);
        setStatuses((s) => ({ ...s, [entry.seq]: { kind: 'pending', tokenId: entry.tokenId } }));
    }, [chainId, address]);

    const forget = useCallback((seq) => {
        if (!chainId || !address) return;
        const seqStr = typeof seq === 'string' ? seq : String(seq);
        const next = removePendingDraw(chainId, address, seqStr);
        setEntries(next);
        setStatuses((s) => {
            const { [seqStr]: _, ...rest } = s;
            return rest;
        });
    }, [chainId, address]);

    /**
     * Poll loop. Effect deps are intentionally narrow: only re-mount when chain
     * / contract / poll cadence / enabled flag flips. Account / contract closures
     * are read fresh from refs on each tick.
     */
    useEffect(() => {
        aliveRef.current = true;
        if (!enabled || !ScratchCardContractAddress || !chainId) return undefined;

        const tick = async () => {
            if (pollingRef.current) return;
            const snapshot = entriesRef.current;
            if (snapshot.length === 0) return;
            pollingRef.current = true;
            try {
                const updates = await classifyAll({
                    config, chainId,
                    contract: ScratchCardContractAddress,
                    entropyAddress, entropyProvider,
                    owner: address,
                    entries: snapshot,
                    timeoutS,
                    pendingDrawFn: pendingDrawRef.current,
                });
                if (aliveRef.current && updates) {
                    setStatuses((prev) => ({ ...prev, ...updates }));
                }
            } finally {
                pollingRef.current = false;
            }
        };

        // Fire immediately on mount / chain change so users see fast updates after
        // a fresh load. Subsequent ticks honor pollMs.
        tick();
        const id = setInterval(tick, pollMs);
        return () => {
            aliveRef.current = false;
            clearInterval(id);
        };
    }, [enabled, ScratchCardContractAddress, chainId, address, pollMs, entropyAddress, entropyProvider, timeoutS, config]);

    /** Trigger a tick the next time entries change (e.g. after addPending). */
    useEffect(() => {
        if (!enabled || entries.length === 0) return;
        // Schedule a one-shot classify pass. Don't block — runs in background.
        const t = setTimeout(() => {
            // Reuse the same classify path the interval uses, via entriesRef.
            // Read latest refs to avoid stale closures.
            (async () => {
                if (pollingRef.current) return;
                pollingRef.current = true;
                try {
                    const updates = await classifyAll({
                        config, chainId,
                        contract: ScratchCardContractAddress,
                        entropyAddress, entropyProvider,
                        owner: address,
                        entries: entriesRef.current,
                        timeoutS,
                        pendingDrawFn: pendingDrawRef.current,
                    });
                    if (aliveRef.current && updates) {
                        setStatuses((prev) => ({ ...prev, ...updates }));
                    }
                } finally {
                    pollingRef.current = false;
                }
            })();
        }, 100);
        return () => clearTimeout(t);
    }, [entries, enabled, chainId, address, ScratchCardContractAddress, entropyAddress, entropyProvider, timeoutS, config]);

    const watched = useMemo(() => entries.map((e) => ({
        ...e,
        status: statuses[e.seq]?.kind ?? 'unknown',
        result: statuses[e.seq] ?? null,
    })), [entries, statuses]);

    return { entries, watched, statuses, timeoutS, reload, addPending, forget, entropyAddress, entropyProvider };
}

/**
 * Classify every entry in one batch. Three-pass:
 *   1. `pendingDraw(seq)` for each entry.
 *   2. For entries still `exists==true`, query the Pyth entropy contract for
 *      `getRequestV2(provider, seq).callbackStatus`. CALLBACK_FAILED →
 *      'failed-claimable' (don't wait for timeout).
 *   3. For entries with `exists==false`, batch-fetch terminal events and
 *      attribute by sequenceNumber where indexed (CallbackFailed / TimedOut)
 *      or by paired (tokenId, owner) ordering (Drawn).
 *
 * Drawn events lack an indexed sequenceNumber (see contract). To attribute
 * correctly when multiple draws of the same tokenId resolve close together,
 * we sort the resolved entries by seq ascending and pair them with Drawn
 * events in their natural log order — which matches Pyth's callback order
 * (Pyth fires callbacks in sequence-number order). This handles the realistic
 * pathological case (rapid back-to-back buyAndDraw) without a contract change.
 */
async function classifyAll({ config, chainId, contract, entropyAddress, entropyProvider, owner, entries, timeoutS, pendingDrawFn }) {
    const updates = {};

    // Pass 1: on-chain pendingDraw
    const pendingResults = await Promise.all(entries.map(async (e) => {
        try {
            const onChain = await pendingDrawFn(BigInt(e.seq));
            return { e, onChain, error: null };
        } catch (err) {
            return { e, onChain: null, error: err };
        }
    }));

    const stillExists = [];
    const resolved = [];
    for (const r of pendingResults) {
        if (r.error) continue; // skip this tick; try again next time
        const cls = classifyDrawState(r.onChain, timeoutS);
        if (cls === 'pending')      stillExists.push({ ...r, classified: 'pending' });
        else if (cls === 'timed-out') stillExists.push({ ...r, classified: 'timed-out-claimable' });
        else                        resolved.push(r);
    }

    // Pass 2: for entries still exists, query Pyth callbackStatus to detect
    // CALLBACK_FAILED early (before entropyTimeout). If entropy address isn't
    // configured, skip — user can still attempt claimFailedDraw manually.
    if (entropyAddress && entropyProvider && stillExists.length > 0) {
        await Promise.all(stillExists.map(async (r) => {
            try {
                const req = await readContract(config, {
                    address: entropyAddress,
                    abi: IEntropyV2ABI,
                    functionName: 'getRequestV2',
                    args: [entropyProvider, BigInt(r.e.seq)],
                });
                if (Number(req?.callbackStatus) === CALLBACK_FAILED) {
                    updates[r.e.seq] = { kind: 'failed-claimable', tokenId: r.e.tokenId, requestedAt: r.e.requestedAt };
                    return;
                }
            } catch { /* if Pyth read fails, fall through to default classification */ }
            updates[r.e.seq] = { kind: r.classified, tokenId: r.e.tokenId, requestedAt: r.e.requestedAt };
        }));
    } else {
        for (const r of stillExists) {
            updates[r.e.seq] = { kind: r.classified, tokenId: r.e.tokenId, requestedAt: r.e.requestedAt };
        }
    }

    // Pass 3: terminal-event attribution for resolved entries.
    if (resolved.length > 0) {
        // Earliest fromBlock across resolved entries — covers all of them.
        let fromBlock;
        for (const r of resolved) {
            if (r.e.blockNumber == null) continue;
            const bn = BigInt(r.e.blockNumber);
            if (fromBlock == null || bn < fromBlock) fromBlock = bn;
        }
        const opts = {
            chainId,
            address: contract,
            fromBlock: fromBlock ?? 'earliest',
            toBlock: 'latest',
        };

        // Failed / TimedOut events are indexed by sequenceNumber → fetch in parallel per entry.
        const seqArgs = resolved.map((r) => BigInt(r.e.seq));

        // Group resolved entries by tokenId for paired Drawn matching.
        const byTokenId = new Map();
        for (const r of resolved) {
            const k = r.e.tokenId;
            if (!byTokenId.has(k)) byTokenId.set(k, []);
            byTokenId.get(k).push(r);
        }

        try {
            const [failedLogs, timedOutLogs, drawnLogsByToken] = await Promise.all([
                getLogs(config, { ...opts, event: evtCallbackFail, args: { sequenceNumber: seqArgs } }),
                getLogs(config, { ...opts, event: evtTimedOut,     args: { sequenceNumber: seqArgs } }),
                Promise.all(Array.from(byTokenId.keys()).map(async (tid) => [tid,
                    await getLogs(config, {
                        ...opts,
                        event: evtDrawn,
                        args: { tokenId: BigInt(tid), owner },
                    }),
                ])),
            ]);

            const failedBySeq = new Map();
            for (const log of failedLogs) {
                const seq = log.args?.sequenceNumber?.toString?.();
                if (seq) failedBySeq.set(seq, log);
            }
            const timedOutBySeq = new Map();
            for (const log of timedOutLogs) {
                const seq = log.args?.sequenceNumber?.toString?.();
                if (seq) timedOutBySeq.set(seq, log);
            }
            const drawnByToken = new Map(drawnLogsByToken);

            // Pair Drawn events with resolved entries in seq-ascending order. Pyth
            // fires callbacks in sequenceNumber order, and the contract emits Drawn
            // synchronously inside the callback, so log order == seq order for the
            // same tokenId+owner.
            for (const [tid, group] of byTokenId) {
                group.sort((a, b) => bigIntCmp(BigInt(a.e.seq), BigInt(b.e.seq)));
                let drawnIdx = 0;
                const drawn = drawnByToken.get(tid) ?? [];
                for (const r of group) {
                    const seq = r.e.seq;
                    if (failedBySeq.has(seq)) {
                        const log = failedBySeq.get(seq);
                        updates[seq] = {
                            kind: 'failed-claimed', tokenId: tid,
                            paidFee: log.args?.paidFee?.toString?.(),
                        };
                        continue;
                    }
                    if (timedOutBySeq.has(seq)) {
                        const log = timedOutBySeq.get(seq);
                        updates[seq] = {
                            kind: 'timed-out-claimed', tokenId: tid,
                            paidFee: log.args?.paidFee?.toString?.(),
                        };
                        continue;
                    }
                    if (drawnIdx < drawn.length) {
                        const log = drawn[drawnIdx++];
                        updates[seq] = {
                            kind: 'drawn', tokenId: tid,
                            bonus: log.args?.bonus?.toString?.() ?? '0',
                            quantity: Number(log.args?.quantity ?? 0),
                            blockNumber: log.blockNumber?.toString?.(),
                            txHash: log.transactionHash,
                        };
                        continue;
                    }
                    // exists==false but no terminal event yet — race window, retry next tick
                    updates[seq] = { kind: 'unknown', tokenId: tid };
                }
            }
        } catch (err) {
            for (const r of resolved) {
                updates[r.e.seq] = { kind: 'unknown', tokenId: r.e.tokenId, error: err?.message };
            }
        }
    }

    return updates;
}

function bigIntCmp(a, b) {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
}

export { evtDrawn, evtCallbackFail, evtTimedOut };
