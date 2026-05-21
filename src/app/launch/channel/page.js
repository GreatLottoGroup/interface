'use client';

import MyChannel from './components/myChannel'
import ChannelList from './components/channelList'

export default function SalesChannel() {
    return (
        <div className="py-2 flex flex-col gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <MyChannel />
            </div>
            <ChannelList hasActions={false} />
        </div>
    );
}
