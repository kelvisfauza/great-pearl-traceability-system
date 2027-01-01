// Run only in an in-memory PostgreSQL instance. Never connects to Supabase.
// Install @electric-sql/pglite@0.3.14 in an isolated test environment first.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const migration = (name) => readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8');
const oldPost = migration('20261123112956_ea12dfb7-887e-4a12-a8a2-8ad1a1b60b5e.sql');
const effectiveWallet = migration('20260901164601_ed57be09-537f-4af3-901b-becac70a92c3.sql');
const oldWallet = migration('20261215070044_df5daf24-37fc-457c-9e51-e21d0cf54c12.sql');
const oldRelease = oldWallet.slice(oldWallet.indexOf('CREATE OR REPLACE FUNCTION public.release_secured_wallet_withdrawal('),oldWallet.indexOf('CREATE OR REPLACE FUNCTION public.prepare_approval_withdrawal('));
const oldTrigger = migration('20261107111906_6c84306b-abde-4a5c-8c0c-06aab14d053c.sql').split('CREATE OR REPLACE FUNCTION public.approval_withdrawal_restore_delete()')[1];
const triggerDefinition = 'CREATE OR REPLACE FUNCTION public.approval_withdrawal_restore_delete()' + oldTrigger;
const fix = migration('20270101200000_exact_failed_withdrawal_reversal.sql');

const seed = async (db) => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.treasury_accounts(code text PRIMARY KEY,name text,balance numeric,allow_negative boolean);
    CREATE TABLE public.treasury_account_entries(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_code text,direction text,amount numeric,balance_after numeric,counter_account text,reference text,ledger_entry_id uuid,
      related_user_email text,related_user_name text,description text,performed_by text,metadata jsonb,created_at timestamptz DEFAULT now());
    CREATE TABLE public.ledger_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text,entry_type text,amount numeric,reference text UNIQUE,source_category text,metadata jsonb);
    CREATE TABLE public.approval_requests(id uuid PRIMARY KEY,status text,type text,amount numeric,details jsonb,payout_status text,payout_ref text,payout_provider text,payout_phone text,payout_attempted_at timestamptz,payout_error text,payout_completed_at timestamptz,payment_method text,updated_at timestamptz);
    CREATE TABLE public.partial_payments(source_type text,source_id text,paid_amount numeric);
    CREATE TABLE public.loans(status text,remaining_balance numeric);
    CREATE TABLE public.overdraft_accounts(outstanding_balance numeric);
    CREATE TABLE public.audit_logs(action text,table_name text,record_id text,record_data jsonb,reason text,performed_by text,department text);
    -- The guard must stop before the secure routine on an unresolved prior attempt.
    CREATE FUNCTION public.secure_wallet_withdrawal(text,numeric,text,text,text,text,text,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'secure routine reached'; END $$;
    INSERT INTO public.treasury_accounts VALUES
      ('user_wallets','User Wallets',100000,false),('invest_earn','Invest & Earn',25000,false),
      ('loans_overdrafts','Loans and Overdrafts',10000,true),('fees_income','Fees',1000,false),
      ('operations','Operations',50000,false),('profits','Profits',50000,false);
  `);
  await db.exec(effectiveWallet);
  await db.exec(oldPost);
  await db.exec(oldRelease);
  await db.exec(triggerDefinition);
  await db.exec('CREATE TRIGGER restore_delete AFTER DELETE ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.approval_withdrawal_restore_delete()');
};
const balances = async (db) => (await db.query('select code,balance::text from public.treasury_accounts order by code')).rows;
const ref = 'WD-APPROVAL-11111111-1111-4111-8111-111111111111-AR-SYNTHETIC';
const feeRef = ref + '-FEE';
const getWallet = async (db) => (await db.query("select public.get_effective_wallet_balance('synthetic')::text as wallet")).rows[0].wallet;
async function secureFixture(db, principal=52000, walletPart=12000, fee=1200) {
  await db.query("insert into public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) values ('synthetic','DEPOSIT',12000,'TEST-OPENING','SELF_DEPOSIT','{}'),('synthetic','WITHDRAWAL',-$1::numeric,$2,'WITHDRAWAL',jsonb_build_object('approval_request_id','11111111-1111-4111-8111-111111111111')),('synthetic','FEE',-$3::numeric,$4,'WITHDRAW_FEE','{\"withdrawal_charge_atomic\":true}')",[principal,ref,fee,feeRef]);
  const rows=(await db.query("select id,reference from public.ledger_entries where reference in ($1,$2)",[ref,feeRef])).rows;
  const pid=rows.find(x=>x.reference===ref).id, fid=rows.find(x=>x.reference===feeRef).id;
  const post = async (account, direction, amount, counter, reference, id) =>
    db.query('select public.treasury_account_post($1,$2,$3,$4,$5,$6)',[account,direction,amount,counter,reference,id]);
  if(walletPart) await post('user_wallets','debit',walletPart,'external',ref,pid);
  if(principal-walletPart) await post('loans_overdrafts','debit',principal-walletPart,'external',ref,pid);
  await post('loans_overdrafts','debit',fee,'fees_income',feeRef,fid);
  await post('fees_income','credit',fee,'user_wallets',feeRef,fid);
}
test('actual original trigger fails; fixed trigger inverses mixed funding and fees exactly once', async () => {
  const db = new PGlite();
  try{
    await seed(db);
    const before=await balances(db);
    await secureFixture(db);
    const secured=await balances(db);
    assert.notDeepEqual(secured,before);
    await assert.rejects(db.query('select public.release_secured_wallet_withdrawal($1,$2)',[ref,'synthetic provider refusal']),/LENDING_POOL_ONLY/);
    assert.deepEqual(await balances(db),secured);
    assert.equal(await getWallet(db),'-41200');
    await db.exec(fix);
    await db.query("insert into public.approval_requests(id,status,type,amount,details,payout_status) values ('11111111-1111-4111-8111-111111111111','Approved','Withdrawal Request',52000,'{\"user_id\":\"synthetic\",\"total_deducted\":0}','failed')");
    await assert.rejects(db.query("select public.prepare_approval_withdrawal('11111111-1111-4111-8111-111111111111','gosente','NEW-REF','test','system')"),/Previous withdrawal funds are still secured/);
    await assert.rejects(db.query("select public.prepare_approval_withdrawal('11111111-1111-4111-8111-111111111111','gosente','AR-SYNTHETIC','test','system')"),/Previous withdrawal funds are still secured/);
    const released=(await db.query('select public.release_secured_wallet_withdrawal($1,$2) as result',[ref,'synthetic provider refusal'])).rows[0].result;
    assert.equal(released.restored,53200);
    assert.deepEqual(await balances(db),before); // including original Invest & Earn and User Wallets split
    assert.equal(await getWallet(db),'12000');
    assert.equal((await db.query("select count(*)::int as n from public.treasury_account_entries where metadata ? 'reversed_entry_id'")).rows[0].n,8);
    assert.equal((await db.query('select public.release_secured_wallet_withdrawal($1,$2) as result',[ref,'duplicate test'])).rows[0].result.already_released,true);
    assert.deepEqual(await balances(db),before);
    // No retry guard after actual restoration (fake secure function deliberately throws).
    await assert.rejects(db.query("select public.prepare_approval_withdrawal('11111111-1111-4111-8111-111111111111','gosente','NEW-REF','test','system')"),/secure routine reached/);
    await assert.rejects(db.query("select public.treasury_account_post('loans_overdrafts','credit',1000,'fees_income')"),/LENDING_POOL_ONLY/);
  } finally { await db.close(); }
});

test('restoration remains atomic when fee income cannot cover its original reversal', async () => {
  const db = new PGlite();
  try{
    await seed(db);
    await secureFixture(db);
    await db.exec(fix);
    // Simulate an inadequate fee balance without altering the original journal.
    await db.exec("update public.treasury_accounts set balance=0 where code='fees_income'");
    const secured=await balances(db);
    await assert.rejects(db.query('select public.release_secured_wallet_withdrawal($1,$2)',[ref,'synthetic provider refusal']),/TREASURY_INSUFFICIENT/);
    assert.deepEqual(await balances(db),secured);
    assert.equal(await getWallet(db),'-41200');
    assert.equal((await db.query("select count(*)::int as n from public.treasury_account_entries where metadata ? 'reversed_entry_id'")).rows[0].n,0);
  } finally { await db.close(); }
});

test('production wallet filter excludes noncash history and leaves separately posted interest for review', async () => {
  const db = new PGlite();
  try {
    await seed(db);
    const before = await balances(db);
    await secureFixture(db);
    // Arbitrary synthetic noncash values, not a real employee or transaction.
    // These are excluded by the exact repository effective-wallet function.
    await db.exec(`INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) VALUES
      ('synthetic','PAYOUT',9000,'TEST-AIRTIME','ALLOWANCE','{"allowance_type":"airtime_allowance"}'),
      ('synthetic','DEPOSIT',5000,'TEST-DATA','ALLOWANCE','{"allowance_type":"data_allowance"}'),
      ('synthetic','MEETING_ATTENDANCE_BONUS_REVERSAL',-3000,'TEST-MEETING','OTHER','{}')`);
    const raw = async () => (await db.query("select sum(amount)::text as balance from public.ledger_entries where user_id='synthetic'")).rows[0].balance;
    assert.equal(await getWallet(db),'-41200');
    assert.equal(await raw(),'-30200');
    await db.exec(`INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
      VALUES('synthetic','WITHDRAWAL',-432,'TEST-INTEREST','OVERDRAFT_INTEREST','{}');
      INSERT INTO public.overdraft_accounts(outstanding_balance) VALUES (41632)`);
    const interestId=(await db.query("select id from public.ledger_entries where reference='TEST-INTEREST'")).rows[0].id;
    await db.query("select public.treasury_account_post('loans_overdrafts','debit',432,'profits','TEST-INTEREST',$1)",[interestId]);
    await db.query("select public.treasury_account_post('profits','credit',432,'user_wallets','TEST-INTEREST',$1)",[interestId]);
    assert.equal(await getWallet(db),'-41632');
    await db.exec(fix);
    await db.query('select public.release_secured_wallet_withdrawal($1,$2)',[ref,'synthetic provider refusal']);
    assert.equal(await getWallet(db),'11568');
    assert.equal(await raw(),'22568');
    const after = await balances(db);
    const expected = before.map(x=>({...x,balance:String(Number(x.balance)+(x.code==='loans_overdrafts'?-432:x.code==='profits'?432:0))}));
    assert.deepEqual(after,expected);
    assert.equal((await db.query("select count(*)::int as n from public.ledger_entries where reference in ('TEST-AIRTIME','TEST-DATA','TEST-MEETING','TEST-INTEREST')")).rows[0].n,4);
    assert.equal((await db.query('select outstanding_balance::text from public.overdraft_accounts')).rows[0].outstanding_balance,'41632');
    // Do not conflate principal/fee restore with a full historic overdraft repair.
    // Actual maintenance, interest attribution, outstanding and aging need a separately
    // validated recovery on a representative schema; the draft does not change them.
  } finally { await db.close(); }
});
