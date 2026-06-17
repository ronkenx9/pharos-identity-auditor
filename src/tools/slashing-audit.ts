import { 
  createPublicClient, 
  http, 
  parseAbiItem, 
  type Address 
} from 'viem';
import { pharosTestnet } from '../chains.js';

export interface SlashRecord {
  amount: bigint;
  reason: string;
  blockNumber: bigint;
  txHash: string;
}

export type TrustStatus =
  | 'highly_trusted'
  | 'trusted'
  | 'caution'
  | 'untrusted'
  | 'slashed';

export interface ReputationSignals {
  /** Holds an ERC-8004 identity NFT. */
  registered: boolean;
  /** Outbound transaction count (nonce) — a cheap proxy for established activity. */
  txCount: number;
  /** Number of on-chain slash events. */
  slashCount: number;
}

export interface ReputationReport {
  agentAddress: string;
  reputationScore: number; // 0 to 100
  status: TrustStatus;
  totalSlashedUsd: number;
  slashes: SlashRecord[];
  signals: ReputationSignals;
  /** Per-component breakdown for transparency. */
  breakdown: { baseline: number; registration: number; activity: number; slashPenalty: number };
}

export interface AuditOptions {
  rpcUrl?: string;
  /** Pass the result of an ERC-8004 lookup so registration boosts the score. */
  registered?: boolean;
}

// Slash/reputation registry that emits AgentSlashed events.
// Override with SLASH_REGISTRY_ADDRESS once the canonical registry is published.
const DEFAULT_SLASH_REGISTRY = '0xBF2928a5969F930EbAAe06F2f984a544D8514cb3' as Address;
const SLASH_REGISTRY_ADDRESS = (process.env.SLASH_REGISTRY_ADDRESS as Address) || DEFAULT_SLASH_REGISTRY;

export async function auditAgentReputation(
  agentAddress: Address,
  options: AuditOptions = {}
): Promise<ReputationReport> {
  const rpc = options.rpcUrl || process.env.PHAROS_RPC_URL || pharosTestnet.rpcUrls.default.http[0];
  const client = createPublicClient({
    chain: pharosTestnet,
    transport: http(rpc),
  });

  const slashes: SlashRecord[] = [];
  let totalSlashedUsd = 0;

  // Activity proxy: an address that has never transacted is "unknown", not safe.
  let txCount = 0;
  try {
    txCount = await client.getTransactionCount({ address: agentAddress });
  } catch {
    // RPC unavailable — treat as no observed activity.
  }
  const registered = options.registered ?? false;

  try {
    // Attempt to query real logs for standard slash event:
    // event AgentSlashed(address indexed agent, uint256 amount, string reason)
    const logs = await client.getLogs({
      address: SLASH_REGISTRY_ADDRESS,
      event: parseAbiItem('event AgentSlashed(address indexed agent, uint256 amount, string reason)'),
      args: {
        agent: agentAddress,
      },
      fromBlock: 0n,
      toBlock: 'latest',
    });

    for (const log of logs) {
      if (log.args.amount && log.args.reason) {
        slashes.push({
          amount: log.args.amount,
          reason: log.args.reason,
          blockNumber: log.blockNumber ?? 0n,
          txHash: log.transactionHash ?? '0x',
        });
        // Convert to USD (assuming 18 decimals and $3000 ETH for scoring)
        totalSlashedUsd += (Number(log.args.amount) / 1e18) * 3000;
      }
    }
  } catch (err) {
    // Suppress and fallback
  }

  // Reputation blends *positive* signals with the slash penalty, so an unknown
  // empty wallet is NOT auto-trusted (the Sybil trap). Components:
  //   baseline     30  — a real, queryable address
  //   registration 30  — holds an ERC-8004 identity NFT
  //   activity   0..40  — established on-chain activity (nonce, capped at 50 txs)
  //   slashPenalty -25 each — on-chain misbehaviour
  const baseline = 30;
  const registration = registered ? 30 : 0;
  const activity = Math.min(40, Math.round((Math.min(txCount, 50) / 50) * 40));
  const slashPenalty = slashes.length * 25;

  const reputationScore = Math.max(0, Math.min(100, baseline + registration + activity - slashPenalty));

  let status: TrustStatus;
  if (slashes.length > 0 && reputationScore < 40) {
    status = 'slashed';
  } else if (reputationScore >= 80) {
    status = 'highly_trusted';
  } else if (reputationScore >= 60) {
    status = 'trusted';
  } else if (reputationScore >= 35) {
    status = 'caution';
  } else {
    status = 'untrusted';
  }

  return {
    agentAddress,
    reputationScore,
    status,
    totalSlashedUsd,
    slashes,
    signals: { registered, txCount, slashCount: slashes.length },
    breakdown: { baseline, registration, activity, slashPenalty },
  };
}
