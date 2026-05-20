import { useConfig } from 'wagmi'
import { ServerUrl } from '@/launch/hooks/globalVars'

const BADGE = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border';

const STATUS_BADGE = {
    drawn:         { label: 'Drawn',              cls: 'bg-success text-bg-base border-success' },
    rolled:        { label: 'Rolled',             cls: 'bg-success/10 text-success border-success/40' },
    waitingDraw:   { label: 'Waiting for Draw',   cls: 'bg-accent-cyan/10 text-accent-cyan border-accent-cyan/40' },
    drawSoon:      { label: 'Draw Soon',          cls: 'bg-accent-cyan text-bg-base border-accent-cyan' },
    waitingRollup: { label: 'Waiting for Rollup', cls: 'bg-warning/10 text-warning border-warning/40' },
};

const getStatusEl = (status) => {
    const meta = STATUS_BADGE[status];
    if (!meta) return null;
    return <span className={`${BADGE} ${meta.cls}`}>{meta.label}</span>;
};

export {
    getStatusEl
}

export function useTargetBlock() {

    const config = useConfig();
    const chainId = config.state.chainId;

    let listStatus = {
        'all': {
            'name': 'All Blocks',
        },
        'waitingDraw': {
            'name': 'Waiting for Draw',
            'status': getStatusEl('waitingDraw')
        },
        'drawSoon': {
            'name': 'Draw Soon',
            'status': getStatusEl('drawSoon')
        },
        'drawn': {
            'name': 'Drawn Blocks',
            'status':  getStatusEl('drawn')
        },
        'waitingRollup': {
            'name': 'Waiting for Roll',
            'status': getStatusEl('waitingRollup')
        },
        'rolled': {
            'name': 'Rolled Blocks',
            'status': getStatusEl('rolled')
        },

    }

    const getServerData = async (path) => {
        const res = await fetch(ServerUrl + path);
        const data = await res.json();
        console.log(data);
        return data;
    }

    const getBlockListFromServer = async (page = 1, pageSize = 10) => {
        let data = await getServerData('/block-list/' + chainId + '/find/all?pageSize=' + pageSize + '&page=' + page);
        return data;
    }

    const getBlockListByStatusFromServer = async (status, executeBlocks, page = 1, pageSize = 10) => {
        let data = await getServerData('/block-list/' + chainId + '/find/status/' + status +'?pageSize=' + pageSize + '&page=' + page);
        console.log("executeBlocks", executeBlocks)
        if(executeBlocks && executeBlocks.length > 0){
            data.result = data.result.filter(item => executeBlocks.indexOf(item.blockNumber) == -1);
        }
        return data;
    }

    const searchBlockFromServer = async (blockNumber) => {
        let data = await getServerData('/block-list/' + chainId + '/search/' + blockNumber);
        return data;
    }

    const getBlockListByNumbersFromServer = async (numbers) => {
        if(numbers.length == 0){
            return [];
        }
        let numbersStr = numbers.join(',');
        let data = await getServerData('/block-list/' + chainId + '/find/blocks/' + numbersStr);
        return data;
    }

    const getTicketsByTokensFromServer = async (tokens) => {
        if(tokens.length == 0){
            return [];
        }
        let tokensStr = tokens.join(',');
        let data = await getServerData('/ticket-list/' + chainId + '/find/token/' + tokensStr);
        return data;
    }

    const getTicketsByOwnerFromServer = async (owner, page = 1, pageSize = 10) => {
        let data = await getServerData('/ticket-list/' + chainId + '/find/owner/' + owner +'?pageSize=' + pageSize + '&page=' + page);
        return data;
    }


    return {
        getBlockListFromServer,
        getBlockListByStatusFromServer,
        searchBlockFromServer,
        getTicketsByTokensFromServer,
        getBlockListByNumbersFromServer,
        getTicketsByOwnerFromServer,
        listStatus,
    }
}
