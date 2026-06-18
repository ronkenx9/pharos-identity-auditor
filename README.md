# Pharos Identity & Reputation Auditor

> Verify an agent's ERC-8004 identity and audit its on-chain reputation on Pharos.

A read-only Pharos agent Skill that checks whether an address holds an **ERC-8004 NFT identity** and scores its trustworthiness from **on-chain slashing history**.

```
ADDRESS ──▶ ERC-8004 LOOKUP ──▶ SLASH AUDIT ──▶ TRUST REPORT
            ownerOf / tokenURI    AgentSlashed     score 0–100 + status
```

## What it does
1. **Identity resolution** — finds the agent's ERC-8004 mint via `Transfer` logs, reads `ownerOf` / `tokenURI`.
2. **Reputation audit** — blends positive signals with on-chain slash events.
3. **Signed attestation** — issues a portable, verifiable `ReputationAttestation` other Skills can trust offline.

## Sybil-resistant scoring
An unknown empty wallet is the *least* trustworthy thing on-chain, so it is **not** auto-trusted. The score blends:

| Component | Points |
|---|---|
| baseline (a real, queryable address) | 30 |
| ERC-8004 registration | +30 |
| on-chain activity (nonce, capped at 50 txs) | 0…+40 |
| each slash event | −25 |

→ a brand-new unregistered wallet scores **30 (caution/untrusted)**; a registered, active, clean agent scores **100**. Status: `highly_trusted | trusted | caution | untrusted | slashed`, with a transparent per-component breakdown in the result.

## Attestations
`PHAROS_ATTEST_REPUTATION` audits an agent and emits an EIP-712 `ReputationAttestation` (`subject, score, status, slashCount, txCount, registered, auditor, issuedAt, expiresAt`). `PHAROS_VERIFY_ATTESTATION` validates the auditor's signature and expiry — so `warden-firewall` allowlists and `agent-pay` ("don't pay the untrusted") can consume a signed trust claim without re-running the audit.

## Honest by design
Never fabricates data. No ERC-8004 mint → *Not Registered* (not a fake token). Reputation uses only real on-chain signals; no demo shortcuts. Point the slash registry at the canonical contract with `SLASH_REGISTRY_ADDRESS`.

## Invariants
- **Read-only** audit — inspects contract state and logs; never moves funds.
- Score 0–100 derived only from real on-chain signals.
- Attestations are tamper-evident: any field change invalidates the auditor signature.

## Quickstart
```bash
npm install
cp .env.example .env        # PHAROS_RPC_URL (+ optional SLASH_REGISTRY_ADDRESS)
npm run build

npm run dev -- --wallet 0xAgentAddress              # audit
npm run dev -- --wallet 0xAgentAddress --attest      # audit + issue signed attestation
npm run mcp                  # MCP server (audit / attest / verify-attestation)
```

## Environment
| Var | Required | Purpose |
|---|---|---|
| `PHAROS_RPC_URL` | no (defaults to testnet) | Pharos RPC endpoint |
| `WALLET_PRIVATE_KEY` | only to issue attestations | Auditor signing key (auditing itself is read-only) |
| `SLASH_REGISTRY_ADDRESS` | no | Override the registry emitting `AgentSlashed` events |

## Network
Pharos Atlantic testnet — chain id `688689`, RPC `https://atlantic.dplabs-internal.com`. Identity registry: `0x8004A818BFB912233c491871b3d84c89A494BD9e`.

## Composition (Phase 2)
Gates [`pharos-agent-pay`](https://github.com/ronkenx9/pharos-agent-pay) (don't pay an untrusted agent) and informs [`pharos-warden-firewall`](https://github.com/ronkenx9/pharos-warden-firewall) destination allowlists.

See [SKILL.md](./SKILL.md) for the full action reference. MIT.
