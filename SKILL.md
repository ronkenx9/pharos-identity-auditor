---
name: pharos-identity-auditor
version: 1.0.0
description: Resolves ERC-8004 NFT registries and audits execution history / slashing logs for Pharos agents.
authors:
  - roninxx
tags:
  - pharos
  - identity
  - reputational
  - compliance
  - auditor
frameworks:
  - claude-code
  - codex
  - mcp
---

# Pharos Agent Identity & Reputation Auditor

A verification tool for checking an agent's on-chain registration status (ERC-8004 NFT identity) and auditing its execution logs, slash events, and overall trust scoring.

## Trigger Phrases
- "Audit agent [address]"
- "Check registration for agent [address]"
- "Is agent [address] trusted?"
- "Get slash records for [address]"

## Invariants
- Read-only: this skill only inspects contract states and event logs. It never moves funds.
- Evaluates reputation on a scale of 0 to 100 based on slashing history.
