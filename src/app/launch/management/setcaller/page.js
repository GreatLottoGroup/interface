'use client';

import PartnerRoleM from '../components/partnerRoleM'

// 阶段 G（admin 重写）重建 PARTNER 角色授权页：直接渲染 PartnerRoleM 面板
// （grant/revoke PARTNER_CONTRACT_ROLE，目标合约下拉选择）。
export default function SetCaller() {
    return (
        <div className="py-2 flex flex-col gap-4">
            <PartnerRoleM />
        </div>
    );
}
