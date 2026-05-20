'use client';

import '../demo/demo.css';
import './landing.css';

export default function DemoLandingPage() {
    return (
        <div className="gl-demo">
            <div className="gl-shell gll-no-bottomnav">

                {/* ===== Header ===== */}
                <header className="gl-header">
                    <div className="gl-logo">
                        <span className="gl-logo-mark">G</span>
                        <span>Great Lotto</span>
                    </div>
                    <nav className="gl-nav-desktop">
                        <a className="gl-nav-link active">Home</a>
                        <a className="gl-nav-link">How it works</a>
                        <a className="gl-nav-link">Tokenomics</a>
                        <a className="gl-nav-link">Channels</a>
                        <a className="gl-nav-link">Docs</a>
                    </nav>
                    <button className="gl-btn gl-btn-primary gl-btn-sm">Launch app</button>
                </header>

                {/* ===== 1. HERO ===== */}
                <section className="gll-hero">
                    <div className="gll-hero-badge">
                        <span className="gll-hero-badge-dot" />
                        <span>ISSUE #2058 · LIVE NOW</span>
                    </div>
                    <h1 className="gll-hero-title">
                        Pick 5+2.
                        <br />
                        <span className="gll-hero-title-accent">Win on-chain.</span>
                    </h1>
                    <p className="gll-hero-subtitle">
                        Every draw is verifiable. Every prize auto-settles. Every block matters.
                        No house, no custodian — just code, math, and Ethereum.
                    </p>

                    <div className="gll-hero-cta">
                        <button className="gl-btn gl-btn-primary">
                            Launch app <span style={{ marginLeft: 4 }}>→</span>
                        </button>
                        <button className="gl-btn gl-btn-secondary">Read docs</button>
                    </div>

                    <div className="gll-hero-stats">
                        <div className="gll-hero-stat">
                            <div className="gll-hero-stat-value gl-mono">$128,540</div>
                            <div className="gll-hero-stat-label">Live Pool</div>
                        </div>
                        <div className="gll-hero-stat">
                            <div className="gll-hero-stat-value gl-mono">2,058</div>
                            <div className="gll-hero-stat-label">Issues Drawn</div>
                        </div>
                        <div className="gll-hero-stat">
                            <div className="gll-hero-stat-value gl-mono">12,847</div>
                            <div className="gll-hero-stat-label">Tickets Sold</div>
                        </div>
                        <div className="gll-hero-stat">
                            <div className="gll-hero-stat-value gl-mono">3,412</div>
                            <div className="gll-hero-stat-label">Investors</div>
                        </div>
                    </div>

                    <div className="gll-chains">
                        <span>Deployed on</span>
                        <span className="gll-chain-pill">
                            <span className="gll-chain-dot" /> Ethereum
                        </span>
                        <span className="gll-chain-pill">
                            <span className="gll-chain-dot violet" /> Sepolia
                        </span>
                        <span className="gll-chain-pill">
                            <span className="gll-chain-dot pink" /> Holesky
                        </span>
                    </div>
                </section>

                {/* ===== 2. WHY ON-CHAIN ===== */}
                <section className="gll-section-pad">
                    <div className="gll-section-eyebrow">Why on-chain</div>
                    <h2 className="gll-section-h2">Trustless by design, not by promise</h2>
                    <p className="gll-section-lead">
                        Every part of the protocol — randomness, prize pool, payout — runs on
                        Ethereum smart contracts. Anyone can verify. No one can tamper.
                    </p>

                    <div className="gll-features">
                        <div className="gl-card">
                            <div className="gll-feature-icon">⚡</div>
                            <h3 className="gll-feature-title">Verifiable Randomness</h3>
                            <p className="gll-feature-desc">
                                Draws are seeded by future block hashes — committed in advance,
                                revealed by the chain itself. No oracle, no operator.
                            </p>
                            <a className="gll-feature-link">View commit logic →</a>
                        </div>

                        <div className="gl-card">
                            <div className="gll-feature-icon">🔒</div>
                            <h3 className="gll-feature-title">Non-custodial Pools</h3>
                            <p className="gll-feature-desc">
                                Ticket revenue goes straight into <code>PrizePool</code> and
                                <code> GuaranteePool</code> contracts. Funds are released only by
                                code — never held by us.
                            </p>
                            <a className="gll-feature-link">View PrizePool →</a>
                        </div>

                        <div className="gl-card">
                            <div className="gll-feature-icon">📜</div>
                            <h3 className="gll-feature-title">Open Contracts</h3>
                            <p className="gll-feature-desc">
                                Source verified on Etherscan. Audited. Forkable. The protocol
                                belongs to the people who hold and play it.
                            </p>
                            <a className="gll-feature-link">Read contracts →</a>
                        </div>
                    </div>
                </section>

                {/* ===== 3. HOW IT WORKS ===== */}
                <section className="gll-section-pad">
                    <div className="gll-section-eyebrow">How it works</div>
                    <h2 className="gll-section-h2">From a tap to a payout — entirely on-chain</h2>
                    <p className="gll-section-lead">
                        The block clock is the draw clock. Every issue lives, draws, and settles
                        purely from chain state.
                    </p>

                    <div className="gll-flow">
                        <div className="gll-flow-step">
                            <div className="gll-flow-num" />
                            <h3 className="gll-flow-title">Pick numbers</h3>
                            <p className="gll-flow-desc">
                                Choose 5 reds (1–35) and 2 blues (1–12). Or quick-pick on-chain
                                using your wallet entropy.
                            </p>
                        </div>
                        <div className="gll-flow-step">
                            <div className="gll-flow-num" />
                            <h3 className="gll-flow-title">On-chain commit</h3>
                            <p className="gll-flow-desc">
                                One transaction with USDT, USDC, DAI, WETH or GLC. EIP-2612
                                permit when supported — no double approval.
                            </p>
                        </div>
                        <div className="gll-flow-step">
                            <div className="gll-flow-num" />
                            <h3 className="gll-flow-title">Block-driven draw</h3>
                            <p className="gll-flow-desc">
                                Every N blocks, the contract reads a future blockhash as the
                                seed. The draw is deterministic and public.
                            </p>
                        </div>
                        <div className="gll-flow-step">
                            <div className="gll-flow-num" />
                            <h3 className="gll-flow-title">Auto settle</h3>
                            <p className="gll-flow-desc">
                                Winners claim with one click. Investment & DAO holders auto-share
                                a slice. Channels earn referral fees on-chain.
                            </p>
                        </div>
                    </div>
                </section>

                {/* ===== 4. TOKENOMICS ===== */}
                <section className="gll-section-pad">
                    <div className="gll-section-eyebrow">Tokenomics</div>
                    <h2 className="gll-section-h2">Three tokens, one economy</h2>
                    <p className="gll-section-lead">
                        Players, investors and governors each get a token aligned to their role
                        — and each captures a different slice of the protocol.
                    </p>

                    <div className="gll-tokens">
                        <div className="gll-token">
                            <span className="gll-token-symbol">GLC · ERC-20</span>
                            <h3 className="gll-token-title">Great Coin</h3>
                            <p className="gll-token-desc">
                                Pay for tickets. Receive prizes. The native settlement token of
                                the protocol, fully on-chain.
                            </p>
                            <div className="gll-token-meta">
                                <div>
                                    <div className="gll-token-meta-label">Supply</div>
                                    <div className="gll-token-meta-value">21,000,000</div>
                                </div>
                                <div>
                                    <div className="gll-token-meta-label">Decimals</div>
                                    <div className="gll-token-meta-value">18</div>
                                </div>
                            </div>
                        </div>

                        <div className="gll-token gll-token-violet">
                            <span className="gll-token-symbol">INV · ERC-20</span>
                            <h3 className="gll-token-title">Investment Coin</h3>
                            <p className="gll-token-desc">
                                Stake into the prize pool. Share unclaimed prizes & protocol
                                yield. Fully composable with the wider DeFi stack.
                            </p>
                            <div className="gll-token-meta">
                                <div>
                                    <div className="gll-token-meta-label">Pool TVL</div>
                                    <div className="gll-token-meta-value">$842K</div>
                                </div>
                                <div>
                                    <div className="gll-token-meta-label">Holders</div>
                                    <div className="gll-token-meta-value">3,412</div>
                                </div>
                            </div>
                        </div>

                        <div className="gll-token gll-token-pink">
                            <span className="gll-token-symbol">DAO · ERC-20</span>
                            <h3 className="gll-token-title">DAO Coin</h3>
                            <p className="gll-token-desc">
                                Govern protocol parameters. Earn benefit-pool dividends.
                                One-token-one-vote, on-chain proposals, no off-chain trust.
                            </p>
                            <div className="gll-token-meta">
                                <div>
                                    <div className="gll-token-meta-label">Voters</div>
                                    <div className="gll-token-meta-value">1,284</div>
                                </div>
                                <div>
                                    <div className="gll-token-meta-label">Proposals</div>
                                    <div className="gll-token-meta-value">42</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ===== 5. SALES CHANNELS ===== */}
                <section className="gll-section-pad">
                    <div className="gll-channel">
                        <div>
                            <div className="gll-section-eyebrow" style={{ textAlign: 'left' }}>Sales channels</div>
                            <h2 className="gll-section-h2" style={{ textAlign: 'left', margin: '0 0 16px 0' }}>
                                Sell tickets, earn on-chain
                            </h2>
                            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                                Anyone can become a channel — a community, a DApp, a Telegram bot —
                                and earn a fee on every ticket sold through them. No paperwork.
                                One contract call.
                            </p>
                            <ul className="gll-channel-list">
                                <li>Permissionless registration via <code>SalesChannel</code></li>
                                <li>Configurable referral split, encoded in the channel ID</li>
                                <li>Settled per ticket, withdrawable any time</li>
                                <li>Fully traceable on Etherscan — no hidden flow</li>
                            </ul>
                            <button className="gl-btn gl-btn-secondary">Become a channel</button>
                        </div>

                        <div className="gll-code">
                            <div className="gll-code-header">
                                <span className="gll-code-dot" />
                                <span className="gll-code-dot" />
                                <span className="gll-code-dot" />
                                <span className="gll-code-name">SalesChannel.sol · register</span>
                            </div>
                            <div><span className="gll-code-comment">// Become a channel in one tx</span></div>
                            <div>
                                <span className="gll-code-keyword">function</span>{' '}
                                <span className="gll-code-fn">registerChannel</span>(
                            </div>
                            <div>{'  '}<span className="gll-code-keyword">address</span> beneficiary,</div>
                            <div>{'  '}<span className="gll-code-keyword">uint16</span> shareBps{'  '}<span className="gll-code-comment">// e.g. 200 = 2%</span></div>
                            <div>) <span className="gll-code-keyword">external returns</span> (<span className="gll-code-keyword">bytes32</span> channelId);</div>
                            <br />
                            <div><span className="gll-code-comment">// Earn on every ticket</span></div>
                            <div>
                                <span className="gll-code-keyword">event</span>{' '}
                                <span className="gll-code-fn">ChannelRevenue</span>(
                            </div>
                            <div>{'  '}<span className="gll-code-keyword">bytes32 indexed</span> channelId,</div>
                            <div>{'  '}<span className="gll-code-keyword">uint256</span> amount</div>
                            <div>);</div>
                        </div>
                    </div>
                </section>

                {/* ===== 6. LIVE STATS ===== */}
                <section className="gll-section-pad">
                    <div className="gll-section-eyebrow">Live protocol stats</div>
                    <h2 className="gll-section-h2">Numbers, on-chain, right now</h2>
                    <p className="gll-section-lead">All values stream from the contract. No backend.</p>

                    <div className="gll-bigstats">
                        <div className="gll-bigstat">
                            <div className="gll-bigstat-value">$4.2M</div>
                            <div className="gll-bigstat-label">Total Distributed</div>
                        </div>
                        <div className="gll-bigstat">
                            <div className="gll-bigstat-value">2,058</div>
                            <div className="gll-bigstat-label">Issues Drawn</div>
                        </div>
                        <div className="gll-bigstat">
                            <div className="gll-bigstat-value">8,914</div>
                            <div className="gll-bigstat-label">Unique Winners</div>
                        </div>
                        <div className="gll-bigstat">
                            <div className="gll-bigstat-value">3,412</div>
                            <div className="gll-bigstat-label">Active Investors</div>
                        </div>
                    </div>
                </section>

                {/* ===== 7. CTA ===== */}
                <section className="gll-section-pad">
                    <div className="gll-cta">
                        <h2 className="gll-cta-title">Ready to play on-chain?</h2>
                        <p className="gll-cta-sub">Connect a wallet. Pick your numbers. The chain handles the rest.</p>
                        <div className="gl-row" style={{ justifyContent: 'center' }}>
                            <button className="gl-btn gl-btn-primary">Launch app →</button>
                            <button className="gl-btn gl-btn-ghost">Read whitepaper</button>
                        </div>
                    </div>
                </section>

                {/* ===== Footer ===== */}
                <footer className="gll-footer">
                    <div className="gll-footer-grid">
                        <div>
                            <div className="gl-logo" style={{ marginBottom: 12 }}>
                                <span className="gl-logo-mark">G</span>
                                <span>Great Lotto</span>
                            </div>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0, maxWidth: 320 }}>
                                A fully on-chain lottery protocol. Trustless, auditable, owned by its players.
                            </p>
                        </div>
                        <div>
                            <div className="gll-footer-col-title">Protocol</div>
                            <a className="gll-footer-link">Launch app</a>
                            <a className="gll-footer-link">Tokenomics</a>
                            <a className="gll-footer-link">Channels</a>
                            <a className="gll-footer-link">DAO</a>
                        </div>
                        <div>
                            <div className="gll-footer-col-title">Resources</div>
                            <a className="gll-footer-link">Documentation</a>
                            <a className="gll-footer-link">Whitepaper</a>
                            <a className="gll-footer-link">Audit reports</a>
                            <a className="gll-footer-link">GitHub</a>
                        </div>
                        <div>
                            <div className="gll-footer-col-title">Community</div>
                            <a className="gll-footer-link">Discord</a>
                            <a className="gll-footer-link">X / Twitter</a>
                            <a className="gll-footer-link">Telegram</a>
                            <a className="gll-footer-link">Mirror</a>
                        </div>
                    </div>
                    <div className="gll-footer-bottom">
                        <span>© 2026 Great Lotto Protocol</span>
                        <span>GreatLotto · 0x0dEC…C483</span>
                    </div>
                </footer>

            </div>
        </div>
    );
}
