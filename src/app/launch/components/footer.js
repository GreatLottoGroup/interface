'use client';

import FooterH from "@/components/footer"
import { useContext } from 'react'
import { IsMobileContext } from '@/hooks/mediaQueryContext';

export default function Footer() {
    const isMobile = useContext(IsMobileContext);

    if (isMobile) {
        return <div aria-hidden />;
    }else{
        return <FooterH/>
    }

}
