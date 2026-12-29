/**
 * Adds one account per role to the database the CRM uses.
 * It only adds accounts that are missing; it never changes or deletes anything.
 * Usage: node create_accounts.cjs   (then paste the MongoDB connection string)
 */
const crypto = require('crypto');
const dns = require('dns');
const readline = require('readline/promises');
const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');

const ACCOUNTS = [
  ['Super Admin', 'super@edulead.com', 'SUPER_ADMIN'],
  ['Admin', 'admin@edulead.com', 'ADMIN'],
  ['Telecaller', 'caller@edulead.com', 'TELECALLER'],
  ['Counselor', 'counselor.new@edulead.com', 'COUNSELOR'],
  ['Social Media', 'media@edulead.com', 'SOCIAL_MEDIA'],
  ['Field Marketing', 'field@edulead.com', 'FIELD_MARKETING'],
  ['Agent Manager', 'agent@edulead.com', 'AGENT_MANAGER'],
  ['AI Operator', 'ai@edulead.com', 'AI_OPERATOR']
];
const ALL_DATA = ['SUPER_ADMIN', 'ADMIN'];

async function main() {
  let uri = process.env.MONGODB_URI;
  if (!uri) {
    const input = readline.createInterface({ input: process.stdin, output: process.stdout });
    uri = (await input.question('Paste the MongoDB connection string and press Enter:\n')).trim();
    input.close();
  }

  // Some networks cannot look up mongodb+srv addresses, so use public DNS servers
  if (uri.startsWith('mongodb+srv://')) dns.setServers(['8.8.8.8', '1.1.1.1']);

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  try {
    await client.connect();
    const users = client.db(process.env.DB_NAME || 'edulead_crm').collection('users');
    console.log(`\nConnected. Accounts already there: ${await users.countDocuments({})}\n`);

    for (const [name, email, role] of ACCOUNTS) {
      if (await users.findOne({ email })) {
        console.log(`Skipped  ${email} (already exists)`);
        continue;
      }
      const password = crypto.randomBytes(9).toString('hex');
      await users.insertOne({
        name, email, role,
        password: await bcrypt.hash(password, 10),
        teamId: null,
        dataScope: ALL_DATA.includes(role) ? 'ALL_LEADS' : 'ONLY_ASSIGNED',
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date()
      });
      console.log(`Added    ${email}  password: ${password}`);
    }
    console.log('\nSave these passwords now. They are not shown again.');
  } finally {
    await client.close();
  }
}

main().catch(error => {
  console.error('\nFailed:', error.message);
  process.exitCode = 1;
});
