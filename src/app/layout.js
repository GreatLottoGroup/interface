'use client';

import { Suspense, useState } from 'react';
import './globals.css'

import ChannelCapture from './components/channelCapture';

import { fontSans, fontMono } from './styles/fonts';

import { useI18nLocale } from './hooks/i18nLocale'
import { LocaleContext, SwitchLocaleContext } from './hooks/localeContext'

import { useMediaQueryContext } from './hooks/mediaQuery';
import { IsMobileContext, IsTabletContext, IsDesktopContext } from "./hooks/mediaQueryContext"
import { BottomSpaceContext, SetBottomSpaceContext } from './hooks/bottomSpaceContext';


import {NextIntlClientProvider} from 'next-intl';

export default function RootLayout({ children }) {

    const {locale, switchLocale, messages} = useI18nLocale()
    const {isMobile, isTablet, isDesktop} = useMediaQueryContext()
    const [bottomSpace, setBottomSpace] = useState(0)

  return (
    <html lang={locale} className={`dark ${fontSans.variable} ${fontMono.variable}`}>
        <head>
            <meta charSet="utf-8" />
            <meta httpEquiv="X-UA-Compatible" content="IE=edge,chrome=1" />
            <title>Great Lotto</title>
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
            <meta name="description" content="Best Lotto in the world" />

            <link rel="manifest" href="/manifest.json"/>

            <meta name="application-name" content="Great Lotto" />
            <meta name="apple-mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-status-bar-style" content="default" />
            <meta name="apple-mobile-web-app-title" content="Great Lotto" />
            <meta name="mobile-web-app-capable" content="yes" />
            <meta name="theme-color" content="#0A0E1A" />
            <meta name="format-detection" content="telephone=no" />
            <meta name="apple-touch-fullscreen" content="yes"/>

            <link rel="apple-touch-icon" href="/icons/icon-192.png"/>
            <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192.png" />
            <link rel="apple-touch-icon" sizes="512x512" href="/icons/icon-512.png" />
            <link rel="apple-touch-icon-precomposed" sizes="114x114" href="/icons/icon-114.png"></link>

            <link rel="icon" type="image/svg+xml" href="/logo-icon.svg" />
            <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png" />
            <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16.png" />

            <link rel="shortcut icon" href="/favicon.ico" />

        </head>
        <body>
            {/* Site-wide referral capture: persists `?chn=<id>` (incl. homepage) so the
                sales-channel survives client-side navigation. Suspense required for
                useSearchParams under static export. */}
            <Suspense fallback={null}><ChannelCapture /></Suspense>
            <IsMobileContext.Provider value={isMobile}>
            <IsTabletContext.Provider value={isTablet}>
            <IsDesktopContext.Provider value={isDesktop}>
            <BottomSpaceContext.Provider value={bottomSpace}>
            <SetBottomSpaceContext.Provider value={setBottomSpace}>
                <LocaleContext.Provider value={locale}>
                    <SwitchLocaleContext.Provider value={switchLocale}>
                        <NextIntlClientProvider key={locale} locale={locale} messages={messages} timeZone="UTC">
                            {children}
                        </NextIntlClientProvider>
                    </SwitchLocaleContext.Provider>
                </LocaleContext.Provider>
            </SetBottomSpaceContext.Provider>
            </BottomSpaceContext.Provider>
            </IsDesktopContext.Provider>
            </IsTabletContext.Provider>
            </IsMobileContext.Provider>
        </body>
    </html>
  )
}
