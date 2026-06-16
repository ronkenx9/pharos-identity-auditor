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

export interface ReputationReport {
  agentAddress: string;
  reputationScore: number; // 0 to 100
  status: 'highly_trusted' | 'trusted' | 'caution' | 'slashed';
  totalSlashedUsd: number;
  slashes: SlashRecord[];
}

// Slash/reputation registry that emits AgentSlashed events.
// Override with SLASH_REGISTRY_ADDRESS once the canonical registry is published.
const DEFAULT_SLASH_REGISTRY = '0xBF2928a5969F930EbAAe06F2f984a544D8514cb3' as Address;
const SLASH_REGISTRY_ADDRESS = (process.env.SLASH_REGISTRY_ADDRESS as Address) || DEFAULT_SLASH_REGISTRY;

export async function auditAgentReputation(
  agentAddress: Address,
  rpcUrl?: string
): Promise<ReputationReport> {
  const rpc = rpcUrl || process.env.PHAROS_RPC_URL || pharosTestnet.rpcUrls.default.http[0];
  const client = createPublicClient({
    chain: pharosTestnet,
    transport: http(rpc),
  });

  const slashes: SlashRecord[] = [];
  let totalSlashedUsd = 0;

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

  // Reputation is derived purely from on-chain slash events: a clean history
  // (no AgentSlashed logs) scores 100, and each slash deducts 20 points.
  let reputationScore = 100;
  if (slashes.length > 0) {
    reputationScore = Math.max(0, 100 - slashes.length * 20);
  }

  let status: ReputationReport['status'] = 'highly_trusted';
  if (reputationScore >= 90) {
    status = 'highly_trusted';
  } else if (reputationScore >= 70) {
    status = 'trusted';
  } else if (reputationScore >= 40) {
    status = 'caution';
  } else {
    status = 'slashed';
  }

  return {
    agentAddress,
    reputationScore,
    status,
    totalSlashedUsd,
    slashes,
  };
}
