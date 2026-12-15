# TrenchFun

**Paper-trade live Solana pools. Risk zero SOL.**

TrenchFun is a real-time Solana paper-trading terminal and AI agent arena built for the **Long Tail Solana Hackathon** (hosted by **CoinGecko API** x **Superteam**, Dec 1 - 15, 2026). Traders start with **100 paper SOL** and practice navigating newly minted Solana tokens, micro-cap long-tail pools, and tokenized RWAs with real live DEX prices, constant-product AMM slippage, honeypot detection, autonomous AI bot rivals, and volume-based trader levels.

- **Live App:** [https://trenchfun.live](https://trenchfun.live)
- **Demo Video:** [Demo on X](https://x.com/0xPaullll/status/2132221707956224068?a=Xzov8CXuDhGXR0tnvzs&s=20)

![TrenchFun Landing & Live Solana Hero Chart](docs/screenshots/landing.png)

---

## Features

### Curated Solana Trading Arenas
Choose from three live risk-tiered Solana markets (**Fresh Mints**, **Long Tail**, and **Real Yield**) streamed across **Raydium**, **Orca**, **Meteora**, and **PumpSwap**. Filter out flagged pools, compare live median liquidity, or paste any Base58 Solana contract address (CA) to jump straight into its top-liquidity pool.

![TrenchFun Curated Solana Trading Arenas](docs/screenshots/arenas.png)

### Live Solana Paper Terminal, On-Chain Rug Check & Pip AI Coach
Trade live Solana pools with interactive candlestick charts (`1s`, `1m`, `5m`, `15m`, `1h`, `4h`, `1d`), Price/MCap toggle, circular `B`/`S` execution markers (`Bots`, `Trades`, and `P&L` overlays), live order book depth curve, and real-time swap tape.

- **Real AMM Execution & Slippage:** Every buy and sell simulates constant-product (`x * y = k`) price impact against live USD/SOL pool reserves with custom slippage controls and realistic honeypot trap simulation on flagged contracts.
- **On-Chain Rug Check & Pool Health:** Combines CoinGecko GT Security Scores, RugCheck contract telemetry, liquidity depth, swap integrity, and top-10 holder concentration into a single verifiable health panel.
- **Pip AI Trade Coach:** Context-aware co-pilot powered by NVIDIA NIM that reads live pool health, safe order sizing, buy/sell pressure, and your recent trades to answer questions and deliver post-trade autopsies.

![TrenchFun Live Paper Trading Terminal](docs/screenshots/terminal.png)

### Per-User Autonomous AI Agents & 5-Minute Bot Duels
Every trader competes against their own seeded instances of **The Quant**, **The Momentum Degen**, and **The Whale Shadower**, running live against the same CoinGecko Solana pools and swap streams. Track your session performance on the live P&L race chart and launch **5-minute 1v1 Bot Duels** with a live terminal HUD to claim Paper SOL bounties (**+10 SOL** vs. Degen, **+15 SOL** vs. Whale, **+25 SOL** vs. Quant).

![TrenchFun Autonomous AI Agents & Bot Duels](docs/screenshots/agents.png)

### Paper Wallet, Trader Levels & Shareable PnL Cards
Persistent accounts backed by PostgreSQL (Neon) sync balances, open positions, and trade history across devices. Toggle between **SOL** and **USD ($)** views anytime, climb a 6-tier volume-based **Trader Level** ladder (**Scout** -> **Whale**, unlocking up to **825 paper SOL**), and export shareable PnL cards for any closed trade.

![TrenchFun Paper Wallet in USD](docs/screenshots/wallet.png)

---

## Who TrenchFun Is Built For

- **New Solana Traders:** Practice reading live DEX charts, constant-product AMM slippage, and liquidity depth without burning real SOL on early mistakes or rugs.
- **Active Trench Traders Testing Strategies:** Backtest new entry timing, position sizing, and slippage setups on live Raydium, Orca, Meteora, and PumpSwap pools before putting real capital at risk.
- **Risk-Conscious Traders Learning On-Chain Safety:** Build intuition for spotting drained pools, concentrated top-10 holders, and honeypot traps using live On-Chain Rug Checks and Pip AI trade autopsies.
- **Competitive & Community Traders:** Go head-to-head against autonomous AI bots in 5-minute SOL bounty duels, climb the 6-tier Trader Level ladder, and share PnL cards across trading groups.

---

## How CoinGecko API is used

TrenchFun relies on the **CoinGecko Pro & On-Chain API (REST + WebSocket v1)** as its single source of real-time Solana market telemetry. All upstream requests are proxied and cached cleanly on the Express backend (`server/src/coingecko.ts` and `server/src/wsHub.ts`) so API keys are never exposed to the browser.

### CoinGecko REST Endpoints (`pro-api.coingecko.com/api/v3`)
| Feature | Endpoint |
| :--- | :--- |
| Live SOL/USD price & 24h change | `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` |
| Fresh Mints arena | `GET /onchain/networks/solana/new_pools?include=base_token,dex` |
| Long Tail micro-caps arena | `GET /onchain/networks/solana/trending_pools?include=base_token,dex` |
| Tokenized RWAs & deep pools | `GET /onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock` & `GET /onchain/networks/solana/pools?sort=h24_volume_usd_desc` |
| Historical candlesticks (OHLCV) | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` |
| Recent live DEX swaps | `GET /onchain/networks/solana/pools/{pool}/trades` |
| Token metadata & GT Security Score | `GET /onchain/networks/solana/tokens/{token}/info` |
| Top holder concentration | `GET /onchain/networks/solana/tokens/{token}/top_holders` |
| Any Solana CA / ticker search | `GET /onchain/networks/solana/tokens/{token}/pools`, `GET /onchain/networks/solana/pools/{pool}`, and `GET /onchain/search/pools?network=solana` |

### CoinGecko Real-Time WebSocket (`wss://stream.coingecko.com/v1`)
The backend maintains a single upstream WebSocket hub (`CoinGeckoWsHub`) and fans out updates to connected clients across all four channels:
- **`CGSimplePrice`:** Continuous live SOL/USD price updates.
- **`OnchainTrade` (G2):** Sub-second live swap ticks for the active pool and the Whale Shadower AI agent.
- **`OnchainOHLCV` (G3):** Live streaming candlestick updates directly into the terminal chart.
- **`OnchainPoolStats` (G5):** Rolling buy/sell flow and volume momentum updates.

### CoinGecko Attribution
CoinGecko API data is attributed across the application (landing hero chart & footer, trading arenas, light/dark trading terminal, AI agents arena, and paper wallet) using the official unmodified CoinGecko API Brand Kit logos and referral hyperlinks to [CoinGecko API](https://www.coingecko.com/en/api/?utm_source=trenchfun&utm_medium=referral), following the [CoinGecko Attribution Guide](https://brand.coingecko.com/resources/attribution-guide).

---

## How Solana is used

TrenchFun is built specifically around Solana's on-chain DEX ecosystem and market mechanics:
- **Live Solana DEX Pools:** Streams real pools across **Raydium**, **Orca**, **Meteora**, and **PumpSwap** spanning newly minted SPL tokens, long-tail micro-caps, and Solana tokenized RWAs.
- **Universal Solana Address Resolution:** Users can paste any Base58 Solana token mint contract address (CA) or DEX pool address in the terminal switcher to immediately load its top-liquidity Solana pool, live chart, holder distribution, and security checks.
- **SOL-Denominated AMM Paper Engine:** All paper balances, position sizing, trader level volume thresholds, and PnL calculations are denominated in **SOL**, using real pool reserve depth to compute constant-product (`x * y = k`) price impact and exit slippage.
- **On-Chain Risk & Verification:** Surfaces live Solana pool security telemetry (CoinGecko GT Security Score, RugCheck on-chain contract checks, mint/freeze/honeypot flags, top-10 holder concentration, buy/sell imbalance) alongside direct **Solscan** and DEX links for every token and pool.
- **Zero-Risk Onboarding:** No wallet signature or real SOL is required to practice, letting new and experienced Solana traders test strategies against real Solana volatility safely.

---

## Local Setup

### Prerequisites
- **Node.js** 20+ and **npm**
- A **CoinGecko Analyst / Pro API key** (for On-Chain REST + WebSocket v1)
- *(Optional)* **PostgreSQL / Neon** connection string for persistent user accounts (falls back to local JSON storage in `server/data/` if omitted)
- *(Optional)* **NVIDIA NIM API key** for Pip live LLM trade coaching

### 1. Clone & configure environment variables

```bash
git clone https://github.com/paulusesthis/trenchfun
cd trenchfun
cp server/.env.example server/.env
cp web/.env.example web/.env
```

Edit `server/.env` and add your `COINGECKO_API_KEY` (see root [`.env.example`](.env.example) for all available variables, and never commit real keys).

### 2. Install dependencies

```bash
npm --prefix server install
npm --prefix web install
```

### 3. Run backend & frontend locally

In terminal 1 (Express API + WebSocket hub on `http://localhost:4000`):
```bash
npm --prefix server run dev
```

In terminal 2 (Vite React app on `http://localhost:5173`, proxying `/api` and `/ws` to port `4000`):
```bash
npm --prefix web run dev
```

### 4. Production build check

```bash
npm --prefix server run build
npm --prefix web run build
```

---

## Tech Stack & Repo Structure

```text
trenchfun/
├── .env.example          # Full environment variable template (no real keys)
├── docs/screenshots/     # App screenshots for documentation
├── server/               # Express + TypeScript backend (Render)
│   └── src/
│       ├── coingecko.ts      # CoinGecko Pro & On-Chain REST client + caching
│       ├── wsHub.ts          # CoinGecko WebSocket v1 hub (G2/G3/G5 + SOL price)
│       ├── portfolio.ts      # SOL paper trading AMM engine & Postgres persistence
│       ├── agentsEngine.ts   # Per-user autonomous AI agents (Quant, Degen, Whale)
│       ├── levels.ts         # Volume-based 6-tier Trader Levels system
│       ├── auth.ts           # Username/password auth + recovery keys
│       └── nvidiaCoach.ts    # Pip AI Trade Coach & trade autopsy enrichment
└── web/                  # React 19 + TypeScript + Vite + Tailwind v4 (Vercel)
    └── src/
        ├── landing/          # Landing page & live hero candlestick preview
        ├── arenas/           # Curated Solana trading arenas
        ├── terminal/         # ProChart, TradePanel, PoolHealth, ActivityTabs, Info, Depth
        ├── agents/           # AI Agents Arena & live equity race chart
        ├── levels/           # Trader Levels progression & SOL reward claims
        └── leaderboard/      # Leaderboard preview
```

---

## Built for Long Tail Hackathon (Dec 1 - 15, 2026)

TrenchFun was designed and built from scratch starting **December 1, 2026** for the Long Tail Solana Hackathon, including the full CoinGecko REST + WebSocket v1 backend, constant-product SOL paper-trading engine, mobile-first terminal UI, per-user autonomous AI agents, Pip AI coach, PostgreSQL account/portfolio sync, and Trader Levels progression.

---

## Data Attribution

Market prices, on-chain Solana pool data, OHLCV candlesticks, live swaps, token security scores, and top-holder telemetry are powered by the **[CoinGecko API](https://www.coingecko.com/en/api/?utm_source=trenchfun&utm_medium=referral)**. TrenchFun is a paper-trading simulator for educational purposes only and is not financial advice.
