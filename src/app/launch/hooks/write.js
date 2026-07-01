'use client';

import { useState } from 'react'
import { useConfig  } from 'wagmi'
import { useAddRecentTransaction } from '@rainbow-me/rainbowkit'
import { simulateContract, writeContract, signTypedData, waitForTransactionReceipt, getTransactionReceipt } from 'wagmi/actions'
import { parseSignature } from 'viem'
import { dateFormatLocalWithoutZone} from '@/launch/hooks/dateFormat'
import { useContext } from 'react';
import { SetTransactionContext } from '../hooks/transactionsContext';
import { errorHandle } from '@/launch/hooks/globalVars'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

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
            try {
                tx = await writeContract(config, request)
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
            try {
                transactionReceipt = await waitForTransactionReceipt(config, {hash: tx});
            } catch (err) {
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