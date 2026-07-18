'use client';

import FooterH from "@/components/footer"
import { useContext } from 'react'
import { IsMobileContext } from '@/hooks/mediaQueryContext';

const bottomSpace = 70;

export default function Footer() {
    const isMobile = useContext(IsMobileContext);

    if (isMobile) {
        return <div aria-hidden style={{ height: bottomSpace + 'px' }}  />;
    }else{
        return <FooterH/>
    }

}
