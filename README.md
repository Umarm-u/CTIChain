# CTIChain — Blockchain-Based Cyber Threat Intelligence Sharing

![Solidity](https://img.shields.io/badge/Solidity-0.8.19-363636?logo=solidity)
![Ethereum](https://img.shields.io/badge/Ethereum-Hardhat-FFF100)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![Hardhat](https://img.shields.io/badge/Hardhat-v2-FFF100)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite)
![License](https://img.shields.io/badge/License-MIT-green)

A decentralized platform where organizations collaboratively share cybersecurity threat indicators via smart contracts. Each threat is cryptographically fingerprinted, timestamped, and immutably stored — eliminating the need for a central trusted authority.

---

## Features

- **On-Chain Threat Submission** — submit IP, domain, or hash indicators with severity 1–10; duplicates rejected at the contract level
- **On-Chain Hash Verification** — `keccak256(abi.encodePacked(indicator, description))` verified by the contract on every submission
- **Reputation System** — earn +10 REP per submission, +5 REP when others upvote your threat
- **Organization Registry** — one-time on-chain registration links your wallet to an org name; registered names appear in the threat feed
- **Community Voting** — upvote or downvote threats; one vote per address per threat, own submissions excluded
- **Live Filtering** — search by text; filter by type (IP/DOMAIN/HASH) or severity tier; instant client-side results
- **MetaMask Account Switching** — automatic re-init on account change, page reload on chain change

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Blockchain | Hardhat v2 · Solidity 0.8.19 |
| Ethereum library | Ethers.js v6 |
| Frontend | React 19 · Vite 8 |
| Wallet | MetaMask |

---

## Smart Contract Functions

| Function | Purpose | Access |
|----------|---------|--------|
| `submitThreat(type, indicator, desc, severity, metadataRef)` | Submit a new threat IoC | Any wallet |
| `vote(id, upvote)` | Upvote or downvote a threat | Any wallet except submitter |
| `registerOrganization(name, orgType)` | Register your org (one-time) | Any wallet |
| `getAllThreats()` | Return all submitted threats | Read-only |
| `getReputation(addr)` | Get reputation score for an address | Read-only |
| `getOrganization(addr)` | Get org info for an address | Read-only |

---

## Local Setup

### Prerequisites
- Node.js 22+  ·  MetaMask browser extension

### Step 1 — Install dependencies

```bash
npm install
cd frontend && npm install && cd ..
```

### Step 2 — Compile the contract

```bash
npx hardhat compile
```

### Step 3 — Start local Hardhat node (keep this terminal open)

```bash
npx hardhat node
```

Copy one of the printed private keys to import into MetaMask.

### Step 4 — Deploy to localhost

```bash
npx hardhat run scripts/deploy.cjs --network localhost
```

This automatically writes the contract address and ABI to `frontend/src/utils/`.

### Step 5 — Start the frontend

```bash
cd frontend && npm run dev
```

App runs at **http://localhost:5173**

### MetaMask Setup

1. MetaMask → **Add a network manually**
   - Network Name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Symbol: `ETH`
2. Import account → paste a private key from the `npx hardhat node` output

---

## npm Scripts

| Command | Description |
|---------|-------------|
| `npm run compile` | Compile Solidity contracts |
| `npm run node` | Start local Hardhat blockchain |
| `npm run deploy` | Deploy to localhost (updates frontend utils) |
| `cd frontend && npm run dev` | Start Vite dev server |
| `cd frontend && npm run build` | Production build |

---

## License

MIT
