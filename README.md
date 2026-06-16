# Pharos Identity & Reputation Auditor

> Verify an agent's ERC-8004 identity and audit its on-chain reputation on Pharos.

A read-only Pharos agent Skill that checks whether an address holds an **ERC-8004 NFT identity** and scores its trustworthiness from **on-chain slashing history**.

```
ADDRESS ──▶ ERC-8004 LOOKUP ──▶ SLASH AUDIT ──▶ TRUST REPORT
            ownerOf / tokenURI    AgentSlashed     score 0–100 + status
```

## What it does
1. **Identity resolution** — finds the agent's ERC-8004 mint via `Transfer` logs, reads `ownerOf` / `tokenURI`.
2. **Reputation audit** — queries `AgentSlashed` events from the slash registry.
3. **Trust scoring** — 100 for a clean history, −20 per slash, mapped to `highly_trusted | trusted | caution | slashed`.

## Honest by design
This Skill **never fabricates data**. If no ERC-8004 mint is found, it reports *Not Registered* (not a fake token). Reputation is derived purely from on-chain slash events — there are no demo shortcuts or simulated scores. Point the registry at the canonical contract with `SLASH_REGISTRY_ADDRESS` when published.

## Invariants
- **Read-only** — inspects contract state and logs; never moves funds.
- Reputation scored 0–100 from real slash events only.

## Quickstart
```bash
npm install
cp .env.example .env        # PHAROS_RPC_URL (+ optional SLASH_REGISTRY_ADDRESS)
npm run build

npm run dev -- --wallet 0xAgentAddress
npm run mcp                  # MCP server
```

## Network
Pharos Atlantic testnet — chain id `688689`, RPC `https://atlantic.dplabs-internal.com`. Identity registry: `0x8004A818BFB912233c491871b3d84c89A494BD9e`.

## Composition (Phase 2)
Gates [`pharos-agent-pay`](https://github.com/ronkenx9/pharos-agent-pay) (don't pay an untrusted agent) and informs [`pharos-warden-firewall`](https://github.com/ronkenx9/pharos-warden-firewall) destination allowlists.

See [SKILL.md](./SKILL.md) for the full action reference. MIT.
