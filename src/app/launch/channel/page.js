'use client';

import MyChannel from './components/myChannel'

// 公开 Channel 页只保留「我的渠道」；全渠道列表 + 全局分润/提取指标已挪到管理界面
// （/launch/management/channel 的 channelAdmin 视图）。
export default function SalesChannel() {
    return (
        <div className="py-2 flex flex-col gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <MyChannel />
            </div>
        </div>
    );
}
