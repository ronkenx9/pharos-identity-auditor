import { z } from 'zod';
import { type Address, type Hex } from 'viem';
import { findIdentityByAddress } from '../tools/erc8004.js';
import { auditAgentReputation } from '../tools/slashing-audit.js';
import {
  signAttestation,
  verifyAttestation,
  isExpired,
  type ReputationAttestation,
} from '../tools/attestation.js';

/**
 * Run the full audit for an address: resolve ERC-8004 identity first, then feed
 * registration status into the reputation scorer so it influences trust.
 */
async function runAudit(addr: Address, rpcUrl?: string) {
  const identity = await findIdentityByAddress(addr, rpcUrl);
  const reputation = await auditAgentReputation(addr, { rpcUrl, registered: !!identity });
  return { identity, reputation };
}

export const pharosAuditAgentAction = {
  name: 'PHAROS_AUDIT_AGENT',
  similes: [
    'audit agent reputation',
    'check agent erc8004 status',
    'verify agent details onchain',
    'inspect agent safety log',
  ],
  description: 'Audits an agent address on Pharos Network by verifying its ERC-8004 identity registry records and compiling its execution slashing reputation.',
  schema: z.object({
    agent_address: z.string().describe('The EVM wallet address of the agent to audit'),
    rpc_url: z.string().optional().describe('Custom RPC URL override'),
  }),
  handler: async (_agent: any, input: Record<string, any>) => {
    const addr = input.agent_address as Address;
    const { identity, reputation } = await runAudit(addr, input.rpc_url);

    return {
      status: 'success',
      data: {
        identity: identity || {
          registered: false,
          message: 'No ERC-8004 record found for this address',
        },
        reputation,
      },
      message: 'Agent audit completed successfully.',
    };
  },
};

/**
 * ATTEST — run the audit and issue a signed, portable ReputationAttestation
 * that other agents/Skills can trust without re-querying the chain.
 */
export const pharosAttestReputationAction = {
  name: 'PHAROS_ATTEST_REPUTATION',
  similes: [
    'issue reputation attestation',
    'sign trust attestation',
    'vouch for agent reputation',
  ],
  description: "Audits an agent and issues a signed EIP-712 ReputationAttestation (subject, score, status, signals) that other Skills can verify offline.",
  schema: z.object({
    agent_address: z.string().describe('Agent address to attest'),
    ttl_seconds: z.number().optional().describe('Attestation lifetime in seconds (default 86400)'),
    private_key: z.string().optional().describe('Auditor signing key; defaults to agent/env key'),
    rpc_url: z.string().optional(),
  }),
  handler: async (agent: any, input: Record<string, any>) => {
    const key = (input.private_key || agent?.privateKey || process.env.WALLET_PRIVATE_KEY) as Hex | undefined;
    if (!key) return { status: 'error', message: 'Auditor private key missing.' };

    const addr = input.agent_address as Address;
    const { reputation } = await runAudit(addr, input.rpc_url);
    const { attestation, signature } = await signAttestation(reputation, key, input.ttl_seconds ?? 86_400);

    return {
      status: 'success',
      data: { attestation, signature, reputation },
      message: `Attested ${addr}: ${attestation.status} (score ${attestation.score}).`,
    };
  },
};

const attestationShape = z.object({
  subject: z.string(),
  score: z.number(),
  status: z.string(),
  slashCount: z.number(),
  txCount: z.number(),
  registered: z.boolean(),
  auditor: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  chainId: z.number(),
});

/** VERIFY — confirm an attestation is signed by its auditor and not expired. */
export const pharosVerifyAttestationAction = {
  name: 'PHAROS_VERIFY_ATTESTATION',
  similes: ['verify reputation attestation', 'check trust attestation', 'validate attestation signature'],
  description: 'Verifies a ReputationAttestation signature resolves to its auditor and that it has not expired.',
  schema: z.object({
    attestation: attestationShape,
    signature: z.string(),
  }),
  handler: async (_agent: any, input: Record<string, any>) => {
    const attestation = input.attestation as ReputationAttestation;
    const validSig = await verifyAttestation(attestation, input.signature as Hex);
    const expired = isExpired(attestation);
    return {
      status: validSig && !expired ? 'success' : 'error',
      data: { validSignature: validSig, expired, subject: attestation.subject, auditor: attestation.auditor },
      message: !validSig
        ? 'Signature does not match the declared auditor.'
        : expired
          ? 'Attestation has expired.'
          : `Valid attestation: ${attestation.subject} is ${attestation.status} (score ${attestation.score}).`,
    };
  },
};

export const ACTIONS = {
  PHAROS_AUDIT_AGENT: pharosAuditAgentAction,
  PHAROS_ATTEST_REPUTATION: pharosAttestReputationAction,
  PHAROS_VERIFY_ATTESTATION: pharosVerifyAttestationAction,
};
