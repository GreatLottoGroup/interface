'use client';

import { useState } from 'react'
import { useConfig  } from 'wagmi'
import { useAddRecentTransaction } from '@rainbow-me/rainbowkit'
import { simulateContract, writeContract, signTypedData, waitForTransactionReceipt, getTransactionReceipt, getBlock, estimateMaxPriorityFeePerGas } from 'wagmi/actions'
import { parseSignature } from 'viem'
import { dateFormatLocalWithoutZone} from '@/launch/hooks/dateFormat'
import { useContext } from 'react';
import { SetTransactionContext } from '../hooks/transactionsContext';
import { errorHandle } from '@/launch/hooks/globalVars'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

// Injected wallets (MetaMask) estimate `maxFeePerGas ≈ current-block baseFee` with
// essentially ZERO headroom, and viem does NOT re-estimate fees for json-rpc (injected)
// accounts — its sendTransaction json-rpc branch skips prepareTransactionRequest and passes
// through whatever we hand it. On L2 testnets like arbitrumSepolia the baseFee drifts up
// every block, so the wallet's zero-headroom estimate lands just below the next block's
// baseFee and the sequencer rejects with "max fee per gas less than block base fee".
// We therefore compute maxFeePerGas ourselves from the *fresh* baseFee with a 20% cushion
// and inject it into the request; MetaMask shows it as the site-suggested fee (user can
// still edit). This is the only lever that reaches an injected wallet — chain.fees.
// baseFeeMultiplier does not, since viem never runs its estimator for these accounts.
const FEE_HEADROOM_NUM = 120n;   // baseFee × 120 / 100 → +20% headroom
const FEE_HEADROOM_DEN = 100n;

async function buildFeeOverrides(config, request) {
    // Respect any explicit fee a caller already set; only fill when absent.
    if (request?.maxFeePerGas != null || request?.gasPrice != null) return {};
    try {
        // Fresh reads (not cached): the cushion is only meaningful against the live baseFee.
        // The batch:true transport folds both calls into a single HTTP round trip.
        const [block, maxPriorityFeePerGas] = await Promise.all([
            getBlock(config, { chainId: request?.chainId, blockTag: 'latest' }),
            estimateMaxPriorityFeePerGas(config, { chainId: request?.chainId }),
        ]);
        // Legacy / pre-EIP-1559 chain → no baseFee to cushion; let the wallet decide.
        if (block?.baseFeePerGas == null) return {};
        const maxFeePerGas =
            (block.baseFeePerGas * FEE_HEADROOM_NUM) / FEE_HEADROOM_DEN + maxPriorityFeePerGas;
        return { maxFeePerGas, maxPriorityFeePerGas };
    } catch {
        // Estimation failed (RPC hiccup) → fall back to the wallet's own estimate.
        return {};
    }
}

export default function useWrite() {

    const config = useConfig();

    const setTransaction = useContext(SetTransactionContext);
    const addRecentTransaction = useAddRecentTransaction();      // RainbowKit recent-tx 登记（与 transactionBar 共存）
    const setGlobalToast = useContext(SetGlobalToastContext)

    const [error, setError] = useState()
    const [isLoading, setIsLoading] = useState(false)
    const [isSuccess, setIsSuccess] = useState(false)
    const [isPending, setIsPending] = useState(false)
    const [isConfirm, setIsConfirm] = useState(false)
    const [status, setStatus] = useState('')

    const _errorHandle = (err) => {
        setStatus('error')
        let _err = errorHandle(err);
        setError(_err)
        setGlobalToast({
            status: 'error',
            message: _err?.message ?? _err
        })
    }

    const simulate = async (req) => {
        let result, request;
        try {
            ({ request, result } = await simulateContract(config, req))
        } catch (err) {
            _errorHandle(err);
        }
        return [result, request]
    }

    const write = async (req) => {
        setIsLoading(true)
        setIsSuccess(false)
        setIsPending(false)
        setIsConfirm(false)
        setError()
        setStatus('loading')

        //console.log(req)

        let trans = {
            action: req.functionName,
            time: dateFormatLocalWithoutZone(new Date().getTime())
        }

        let [result, request] = await simulate(req);

        let tx;
        let status;

        // Gate on `request` only. `result` is the simulated RETURN value, which is
        // `undefined` for void contract functions (withdraw / claimPayout / setSellBenefitRate
        // / registerChannel …). Requiring it silently skipped every void write.
        if(request){
            // Inject a 20%-headroom maxFeePerGas so an injected wallet's zero-headroom
            // estimate can't fall below a rising L2 baseFee (see buildFeeOverrides above).
            const feeOverrides = await buildFeeOverrides(config, request);
            try {
                tx = await writeContract(config, { ...request, ...feeOverrides })
            } catch (err) {
                _errorHandle(err);
            }
        }

        //console.log(tx);

        setIsLoading(false)
        if(tx){
            setIsPending(true)
            setStatus('pending')
            setTransaction({
                ...trans,
                hash: tx,
                status: 'pending'
            }, [], true)
            // 并排向 RainbowKit recent-tx 登记（独立第二套记录）。登记后 RainbowKit 内部
            // 监听 receipt 自动推进 pending→confirmed/failed，无需在 confirmed 后再回报；
            // 下方第二次 setTransaction 只服务自有 transactionBar，保持不动。
            // 包 try/catch：该回调在用户于 await 期间断连/切链使快照 address 失效时会 throw
            // （"No address or chain ID found"）；recent-tx 仅是钱包 UI 副作用，失败不得污染
            // 已写入 pending 的主交易流程。
            try {
                addRecentTransaction({ hash: tx, description: req.functionName })
            } catch { /* recent-tx 登记失败不影响主流程 */ }
            setGlobalToast({
                status: 'pending',
                subTitle: 'Waiting for confirmation',
                message: req.functionName
            })
            let transactionReceipt;
            // Tracks whether the wait threw: _errorHandle already toasts in the catch, so the
            // reverted branch below must NOT toast again on the getTransactionReceipt fallback.
            let waitErrored = false;
            try {
                transactionReceipt = await waitForTransactionReceipt(config, {hash: tx});
            } catch (err) {
                waitErrored = true;
                _errorHandle(err);
                transactionReceipt = await getTransactionReceipt(config, {hash: tx})
            }
            setIsPending(false)
            setIsConfirm(true)
            //console.log(transactionReceipt)
            status = transactionReceipt.status;
            setStatus(status);
            setTransaction({
                ...trans,
                hash: tx,
                status
            }, [], true)
            if(status == 'success'){
                setGlobalToast({
                    status: 'success',
                    subTitle: 'Transaction Confirmed',
                    message: req.functionName
                })
            } else if(status == 'reverted' && !waitErrored){
                // A mined-but-reverted tx returns a normal receipt (no throw), so _errorHandle
                // never fires — without this the failure is silent (no success toast, no error).
                // Surface it explicitly so the user sees the buy/issue/deposit failed. Skip when
                // the wait already threw: _errorHandle toasted in the catch, so this would dup it.
                setGlobalToast({
                    status: 'error',
                    subTitle: 'Transaction Reverted',
                    message: req.functionName
                })
            }
        }

        return [tx, status];

    }



    const sign = async (req) => {
        setIsLoading(true)
        setIsSuccess(false)
        setError()

        //console.log(req)

        let signature
        try {
            signature = await signTypedData(config, req);
        } catch (err) {
            _errorHandle(err);
        }

        console.log(signature)

        let s;
        if(signature){
            s = parseSignature(signature);
        }

        console.log(s);

        setIsLoading(false)
        if(signature && s){
            setIsSuccess(true)
        }

        return s;

    }

    return {
        write,
        simulate,
        sign,

        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
        status

    }

}