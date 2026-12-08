// Run before a production deployment, never print secret values.
import fs from 'node:fs';
const config=JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
if(config.d1_databases?.[0]?.database_id==='00000000-0000-0000-0000-000000000000'){
 console.error('Orders setup incomplete: create hatasan-orders in D1 and replace database_id in wrangler.jsonc. See docs/orders/SETUP.md. No deployment performed.');process.exit(1);
}
console.log('D1 production identifier configured. Confirm Access, R2 and provider secrets using docs/orders/SETUP.md.');
