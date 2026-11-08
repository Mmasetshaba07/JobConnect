import { createRequire } from 'node:module';
import { initializeConfig, checkConfiguration } from './local-config.mjs';

const dbRequire = createRequire(new URL('../lib/db/package.json', import.meta.url));
const apiRequire = createRequire(new URL('../artifacts/api-server/package.json', import.meta.url));
let stage = 'configuration';
let client;
let transport;
try {
  await initializeConfig();
  checkConfiguration();
  console.log('Configuration: OK (no secret values displayed)');
  stage = 'database connection';
  const { Client } = dbRequire('pg');
  client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
  await client.connect();
  console.log('Database connection: OK');
  stage = 'verification database schema';
  await client.query('SELECT id,contact_key,username_key,phone_number,password_hash,password_salt,deactivated FROM calling_members LIMIT 0');
  await client.query('SELECT id,email,purpose,code_hash,expires_at,attempts,created_at,name,username,phone_number,password_hash,password_salt FROM member_email_verifications LIMIT 0');
  stage = 'verification database write permissions';
  await client.query('BEGIN');
  // False predicates exercise privileges without changing records.
  await client.query('DELETE FROM member_email_verifications WHERE false');
  await client.query(`INSERT INTO member_email_verifications (email,purpose,code_hash,expires_at)
    SELECT 'diagnostic@example.invalid','signup','not-a-code',now() WHERE false
    ON CONFLICT (email,purpose) DO UPDATE SET attempts=0`);
  await client.query('ROLLBACK');
  console.log('Verification schema, conflict index and write permissions: OK');
  stage = 'SMTP authentication';
  const nodemailer = apiRequire('nodemailer');
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  await transport.verify();
  console.log('SMTP authentication: OK');
  if (process.argv.includes('--send')) {
    stage = 'SMTP send';
    const result = await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: process.env.SMTP_USER,
      subject: 'JobConnect delivery test',
      text: 'This is a delivery test, not a sign-up verification code.',
    });
    console.log(`Test send: accepted=${result.accepted?.length || 0}, rejected=${result.rejected?.length || 0}`);
    console.log('Check the sending account inbox/spam. SMTP acceptance does not prove inbox delivery.');
  }
  console.log('Doctor passed. This does not replace the full application OTP request.');
} catch (error) {
  console.error(`FAILED at ${stage}. Code: ${error.code || error.cause?.code || 'CONFIGURATION'}`);
  if (stage === 'configuration') console.error(error.message);
  console.error('No passwords, email addresses, connection strings or OTPs were logged.');
  process.exitCode = 1;
} finally {
  if (client) {
    await client.query('ROLLBACK').catch(() => {});
    await client.end().catch(() => {});
  }
  transport?.close();
}
