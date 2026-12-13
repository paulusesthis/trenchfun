# TrenchFun

**Paper-trade live Solana pools. Risk zero SOL.**

TrenchFun is a real-time Solana paper-trading terminal and AI agent arena built for the **Long Tail Solana Hackathon** (hosted by **CoinGecko API** x **Superteam**, Dec 1 - 15, 2026). Traders start with **100 paper SOL** and practice navigating newly minted Solana tokens, micro-cap long-tail pools, and tokenized RWAs with real live DEX prices, constant-product AMM slippage, honeypot detection, autonomous AI bot rivals, and volume-based trader levels.

- **Live App:** [https://trenchfun.live](https://trenchfun.live)
- **Demo Video:** [Demo on X](https://x.com/0xPaullll/status/2132221707956224068?a=Xzov8CXuDhGXR0tnvzs&s=20)

---

## Screenshots

| Landing & Live Hero Chart | Live Paper Trading Terminal |
| :---: | :---: |
| ![TrenchFun Landing](docs/screenshots/landing.png) | ![TrenchFun Live Terminal](docs/screenshots/terminal.png) |

| Autonomous AI Agents Arena | Curated Solana Trading Arenas |
| :---: | :---: |
| ![TrenchFun AI Agents](docs/screenshots/agents.png) | ![TrenchFun Arenas](docs/screenshots/arenas.png) |

---

## Key Features

- **Live Solana Paper Terminal:** Interactive candlestick charts (`1s`, `1m`, `5m`, `15m`, `1h`, `4h`, `1d`), live order book depth curve, real-time swap tape, Price/MCap toggle, and instant search by ticker or any Solana contract address (CA).
- **Real AMM Execution & Slippage:** Every paper buy and sell simulates constant-product (`x * y = k`) price impact against the pool's real live USD/SOL reserves, plus honeypot trap simulation when trading flagged pools.
- **Per-User Autonomous AI Agents:** Each trader competes against their own seeded instances of **The Quant**, **The Momentum Degen**, and **The Whale Shadower**, running live against the same CoinGecko Solana pools and real-time swap streams.
- **Pip AI Trade Coach:** Context-aware coaching that inspects live pool health, top-10 holder concentration, slippage, and your open positions to answer questions and deliver post-trade autopsies.
- **Paper Wallet, Volume Levels & PnL Cards:** Persistent accounts backed by PostgreSQL (Neon) with a 6-tier Trader Level progression (**Scout** -> **Whale**, unlocking up to **825 paper SOL** by trading volume) and downloadable shareable PnL cards.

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
- **On-Chain Risk & Verification:** Surfaces live Solana pool security telemetry (GT score, mint/freeze/honeypot flags, top-10 holder concentration, buy/sell imbalance) alongside direct **Solscan** and DEX links for every token and pool.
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

Edit `server/.env` and add your `COINGECKO_API_KEY` (see root [`.env.example`](.env.example) for all available variables — never commit real keys).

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
