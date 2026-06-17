import { verifyTypedData, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { pharosTestnet } from '../chains.js';
import type { ReputationReport, TrustStatus } from './slashing-audit.js';

/**
 * A ReputationAttestation is a durable, signed claim about an agent's
 * trustworthiness, issued by an auditor. Other Skills (warden allowlists,
 * agent-pay "don't pay the untrusted") can consume it and trust the auditor's
 * signature instead of re-running the full on-chain audit themselves.
 *
 * This is the identity-auditor analogue of agent-pay's signed receipt: a
 * portable, tamper-evident artifact that turns a one-off query into shareable,
 * verifiable state.
 */
export interface ReputationAttestation {
  /** The agent this attestation is about. */
  subject: Address;
  score: number;
  status: TrustStatus;
  slashCount: number;
  txCount: number;
  registered: boolean;
  /** Address of the auditor that signed this attestation. */
  auditor: Address;
  issuedAt: string;
  expiresAt: string;
  chainId: number;
}

export const ATTEST_DOMAIN = {
  name: 'PharosIdentityAuditor',
  version: '1',
  chainId: pharosTestnet.id,
  verifyingContract: '0x0000000000000000000000000000000000000000' as Address,
} as const;

export const ATTEST_TYPES = {
  ReputationAttestation: [
    { name: 'subject', type: 'address' },
    { name: 'score', type: 'uint256' },
    { name: 'status', type: 'string' },
    { name: 'slashCount', type: 'uint256' },
    { name: 'txCount', type: 'uint256' },
    { name: 'registered', type: 'bool' },
    { name: 'auditor', type: 'address' },
    { name: 'issuedAt', type: 'uint256' },
    { name: 'expiresAt', type: 'uint256' },
  ],
} as const;

function toTypedMessage(a: ReputationAttestation) {
  return {
    subject: a.subject,
    score: BigInt(a.score),
    status: a.status,
    slashCount: BigInt(a.slashCount),
    txCount: BigInt(a.txCount),
    registered: a.registered,
    auditor: a.auditor,
    issuedAt: BigInt(a.issuedAt),
    expiresAt: BigInt(a.expiresAt),
  };
}

/** Build and sign an attestation from a reputation report. */
export async function signAttestation(
  report: ReputationReport,
  auditorPrivateKey: Hex,
  ttlSeconds = 86_400
): Promise<{ attestation: ReputationAttestation; signature: Hex }> {
  const account = privateKeyToAccount(auditorPrivateKey);
  const now = Math.floor(Date.now() / 1000);
  const attestation: ReputationAttestation = {
    subject: report.agentAddress as Address,
    score: report.reputationScore,
    status: report.status,
    slashCount: report.signals.slashCount,
    txCount: report.signals.txCount,
    registered: report.signals.registered,
    auditor: account.address,
    issuedAt: now.toString(),
    expiresAt: (now + ttlSeconds).toString(),
    chainId: pharosTestnet.id,
  };
  const signature = await account.signTypedData({
    domain: ATTEST_DOMAIN,
    types: ATTEST_TYPES,
    primaryType: 'ReputationAttestation',
    message: toTypedMessage(attestation),
  });
  return { attestation, signature };
}

/** Verify an attestation's signature resolves to its declared auditor. */
export async function verifyAttestation(
  attestation: ReputationAttestation,
  signature: Hex
): Promise<boolean> {
  try {
    return await verifyTypedData({
      address: attestation.auditor,
      domain: ATTEST_DOMAIN,
      types: ATTEST_TYPES,
      primaryType: 'ReputationAttestation',
      message: toTypedMessage(attestation),
      signature,
    });
  } catch {
    return false;
  }
}

export function isExpired(attestation: ReputationAttestation): boolean {
  return BigInt(Math.floor(Date.now() / 1000)) > BigInt(attestation.expiresAt);
}
