const {
    PHASE_DEVELOPMENT_SERVER,
    PHASE_PRODUCTION_BUILD,
  } = require("next/constants");

/** @type {import('next').NextConfig} */
const path = require('path');
const nextConfig = {
    output: 'export',
    images: { unoptimized: true },

    trailingSlash: true,
    
    typescript: {
        ignoreBuildErrors: true,
    },

    webpack: (config) => {
        config.resolve.fallback = { fs: false, net: false, tls: false };
        // @wagmi/connectors 的 baseAccount 连接器经 @base-org/account → @coinbase/cdp-sdk
        // 拉入 @x402/* 支付子模块，而这些子路径未随包发布（cdp-sdk export map 缺失），
        // webpack 打包 rainbowkit → wagmi 连接器时无法解析而失败。
        // 本 DApp 不使用 baseAccount 的 x402 支付路径，直接把整个 @x402 作用域忽略成空模块。
        config.resolve.alias = {
            ...config.resolve.alias,
            '@x402': false,
        };
        return config;
    },

}

/** @type {(phase: string, defaultConfig: import("next").NextConfig) => Promise<import("next").NextConfig>} */
module.exports = async (phase) => {
  
    if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_BUILD) {
      const withSerwist = (await import("@serwist/next")).default({
        // Note: This is only an example. If you use Pages Router,
        // use something else that works, such as "service-worker/index.ts".
        swSrc: "src/app/sw.js",
        swDest: "public/sw.js",
      });
      return withSerwist(nextConfig);
    }
  
    return nextConfig;
};
