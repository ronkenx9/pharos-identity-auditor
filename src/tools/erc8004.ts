import { 
  createPublicClient, 
  http, 
  parseAbiItem, 
  type Address, 
  type Hex 
} from 'viem';
import { pharosTestnet, IDENTITY_REGISTRY_ADDRESS } from '../chains.js';

const ERC8004_ABI = [
  {
    name: 'tokenURI',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'ownerOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: '', type: 'address' }],
  },
] as const;

export interface AgentIdentity {
  tokenId: string;
  owner: Address;
  metadataURI: string;
}

export async function getAgentIdentity(
  tokenId: bigint,
  rpcUrl?: string
): Promise<AgentIdentity | null> {
  const rpc = rpcUrl || process.env.PHAROS_RPC_URL || pharosTestnet.rpcUrls.default.http[0];
  const client = createPublicClient({
    chain: pharosTestnet,
    transport: http(rpc),
  });

  try {
    const [owner, metadataURI] = await Promise.all([
      client.readContract({
        address: IDENTITY_REGISTRY_ADDRESS,
        abi: ERC8004_ABI,
        functionName: 'ownerOf',
        args: [tokenId],
      }),
      client.readContract({
        address: IDENTITY_REGISTRY_ADDRESS,
        abi: ERC8004_ABI,
        functionName: 'tokenURI',
        args: [tokenId],
      }),
    ]);

    return {
      tokenId: tokenId.toString(),
      owner,
      metadataURI,
    };
  } catch (err) {
    // If the contract is not deployed yet or call fails, return null or a dummy mock in fallback mode
    return null;
  }
}

export async function findIdentityByAddress(
  agentAddress: Address,
  rpcUrl?: string
): Promise<AgentIdentity | null> {
  const rpc = rpcUrl || process.env.PHAROS_RPC_URL || pharosTestnet.rpcUrls.default.http[0];
  const client = createPublicClient({
    chain: pharosTestnet,
    transport: http(rpc),
  });

  try {
    // Scan Transfer events to find where the token was minted to this agent address
    const transferLogs = await client.getLogs({
      address: IDENTITY_REGISTRY_ADDRESS,
      event: parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)'),
      args: {
        from: '0x0000000000000000000000000000000000000000',
        to: agentAddress,
      },
      fromBlock: 0n,
      toBlock: 'latest',
    });

    if (transferLogs.length > 0 && transferLogs[0].args.tokenId) {
      const tokenId = transferLogs[0].args.tokenId;
      return getAgentIdentity(tokenId, rpc);
    }
  } catch (err) {
    // RPC/registry unavailable — treat as "not found" rather than fabricating
    return null;
  }

  // No ERC-8004 mint found for this address. Return null so callers can
  // honestly report "not registered" instead of inventing an identity.
  return null;
}
