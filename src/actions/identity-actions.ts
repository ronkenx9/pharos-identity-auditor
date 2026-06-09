import { z } from 'zod';
import { type Address } from 'viem';
import { findIdentityByAddress } from '../tools/erc8004.js';
import { auditAgentReputation } from '../tools/slashing-audit.js';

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
  handler: async (agent: any, input: Record<string, any>) => {
    const { agent_address, rpc_url } = input;
    const addr = agent_address as Address;

    const [identity, reputation] = await Promise.all([
      findIdentityByAddress(addr, rpc_url),
      auditAgentReputation(addr, rpc_url),
    ]);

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
