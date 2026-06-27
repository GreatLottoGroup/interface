'use client';

import Tickets from './components/tickets'

// My Ticket — GLC 余额/兑换迁到顶级 Mine、渠道信息迁到 Channel 页后，
// 彩票 Mine 只保留我的彩票列表（去掉原 My Coins / My Channel 两个 tab）。
export default function Mine() {
    return (
        <div className="py-2">
            <Tickets />
        </div>
    );
}
