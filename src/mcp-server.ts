import { PharosAgentKit, startMcpServer } from 'pharos-agent-kit';
import { pharosAuditAgentAction } from './actions/identity-actions.js';
import dotenv from 'dotenv';

dotenv.config();

const privateKey = process.env.WALLET_PRIVATE_KEY || '0x0000000000000000000000000000000000000000000000000000000000000001';
const rpcUrl = process.env.PHAROS_RPC_URL || 'https://atlantic.dplabs-internal.com';

const agent = new PharosAgentKit(privateKey, rpcUrl);

const actions = {
  PHAROS_AUDIT_AGENT: pharosAuditAgentAction as any,
};

async function main() {
  console.error('Starting Pharos Agent Identity & Reputation Auditor MCP Server...');
  await startMcpServer(actions, agent, {
    name: 'pharos-identity-auditor',
    version: '1.0.0',
  });
}

main().catch((err) => {
  console.error('Failed to start MCP server:', err);
  process.exit(1);
});
