import dotenv from 'dotenv';
import minimist from 'minimist';
import { type Address } from 'viem';
import { findIdentityByAddress } from './tools/erc8004.js';
import { auditAgentReputation } from './tools/slashing-audit.js';

dotenv.config();

async function main() {
  const args = minimist(process.argv.slice(2), {
    string: ['wallet', 'w'],
  });

  const wallet = args.wallet || args.w;

  if (!wallet) {
    console.error('Error: Wallet address is required. Use --wallet <address>');
    console.error('Example: npm run dev -- --wallet 0x72df0bcd7276f2dFbAc900D1CE63c272C4BCcCED');
    process.exit(1);
  }

  try {
    console.log(`Auditing Pharos Agent: ${wallet}...`);
    const [identity, reputation] = await Promise.all([
      findIdentityByAddress(wallet as Address),
      auditAgentReputation(wallet as Address),
    ]);

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('PHAROS AGENT AUDIT REPORT');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    if (identity) {
      console.log(`ERC-8004 NFT ID: ${identity.tokenId}`);
      console.log(`Owner Address:   ${identity.owner}`);
      console.log(`Metadata URI:    ${identity.metadataURI}`);
    } else {
      console.log('ERC-8004 NFT:    Not Registered');
    }
    console.log('─────────────────────────────────');
    console.log(`Reputation Score: ${reputation.reputationScore}/100`);
    console.log(`Trust Status:     ${reputation.status.toUpperCase()}`);
    console.log(`Total Slashed:    $${reputation.totalSlashedUsd.toFixed(2)}`);
    console.log(`Slashes Found:    ${reputation.slashes.length}`);
    if (reputation.slashes.length > 0) {
      reputation.slashes.forEach((s, idx) => {
        console.log(`  ${idx + 1}. Amount: ${s.amount} | Reason: ${s.reason}`);
      });
    }
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  } catch (err: any) {
    console.error('Audit failed:', err.message || err);
    process.exit(1);
  }
}

main();
