import dotenv from 'dotenv';
import minimist from 'minimist';
import { type Address, type Hex } from 'viem';
import { findIdentityByAddress } from './tools/erc8004.js';
import { auditAgentReputation } from './tools/slashing-audit.js';
import { signAttestation } from './tools/attestation.js';

dotenv.config();

async function main() {
  const args = minimist(process.argv.slice(2), {
    string: ['wallet', 'w'],
    boolean: ['attest'],
  });

  const wallet = args.wallet || args.w;

  if (!wallet) {
    console.error('Error: Wallet address is required. Use --wallet <address>');
    console.error('Example: npm run dev -- --wallet 0x72df0bcd7276f2dFbAc900D1CE63c272C4BCcCED');
    process.exit(1);
  }

  try {
    console.log(`Auditing Pharos Agent: ${wallet}...`);
    const identity = await findIdentityByAddress(wallet as Address);
    const reputation = await auditAgentReputation(wallet as Address, { registered: !!identity });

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
    console.log(`Signals:          registered=${reputation.signals.registered}  txCount=${reputation.signals.txCount}  slashes=${reputation.signals.slashCount}`);
    console.log(`Breakdown:        baseline ${reputation.breakdown.baseline} + reg ${reputation.breakdown.registration} + activity ${reputation.breakdown.activity} - slash ${reputation.breakdown.slashPenalty}`);
    console.log(`Total Slashed:    $${reputation.totalSlashedUsd.toFixed(2)}`);
    if (reputation.slashes.length > 0) {
      reputation.slashes.forEach((s, idx) => {
        console.log(`  ${idx + 1}. Amount: ${s.amount} | Reason: ${s.reason}`);
      });
    }

    if (args.attest) {
      const key = process.env.WALLET_PRIVATE_KEY as Hex | undefined;
      if (!key) {
        console.log('\n[attest] skipped — set WALLET_PRIVATE_KEY (auditor key) to issue an attestation.');
      } else {
        const { attestation, signature } = await signAttestation(reputation, key);
        console.log('─────────────────────────────────');
        console.log('SIGNED ATTESTATION');
        console.log(`  auditor:   ${attestation.auditor}`);
        console.log(`  expiresAt: ${attestation.expiresAt}`);
        console.log(`  signature: ${signature.slice(0, 22)}...`);
      }
    }
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  } catch (err: any) {
    console.error('Audit failed:', err.message || err);
    process.exit(1);
  }
}

main();
