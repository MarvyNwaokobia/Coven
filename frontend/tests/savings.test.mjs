// The savings routes against the real SavingsVault: they ask Circle for the right calls, refuse what
// the contract would refuse, and record only what the chain says happened.
import { after, test } from "node:test";
import { callRoute, installFakes, load, makeChecker } from "./helpers/fakes.mjs";
import { ethers, foundryAvailable, SKIP_REASON, startChain } from "./helpers/chain.mjs";

const skip = foundryAvailable() ? false : SKIP_REASON;
const { db, world, reset } = installFakes();

let chain, VAULT, USDC;
if (!skip) {
  chain = await startChain();
  after(() => chain.stop());
  USDC = await chain.deploy("MockUSDC.sol", "MockUSDC");
  const [deployer] = chain.addresses;
  VAULT = await chain.deploy("SavingsVault.sol", "SavingsVault", USDC, deployer, deployer, deployer);
  Object.assign(process.env, { ARC_RPC_URL: chain.rpc, ARC_USDC_ADDRESS: USDC, NEXT_PUBLIC_SAVINGS_VAULT_CONTRACT: VAULT });
}
const challenge = await load("app/api/savings/challenge/route.ts");
const confirm = await load("app/api/savings/confirm/route.ts");
const savings = await load("app/api/savings/route.ts");
const { loadStatement, summarize } = await load("lib/server/statement.ts");
const { syncInboundTransfers } = await load("lib/server/inbound-sync.ts");

test("savings routes follow the contract", { skip }, async (t) => {
  const { check, report } = makeChecker();
  const A = { alice: chain.addresses[1], bob: chain.addresses[2] };
  const usdc = new ethers.Contract(USDC, ["function mint(address,uint256)"], chain.signers[0]);
  await (await usdc.mint(A.alice, 1_000_000_000n)).wait();

  reset();
  db.users = Object.keys(A).map((n) => ({ id: n, username: n, circle_wallet_id: "w-" + n, wallet_address: A[n] }));

  // Send the call the route asked Circle for, as the user's wallet would, and let Circle report it.
  let n = 0;
  let lastHash;
  const approvePin = async (who) => {
    const c = world.challenges.at(-1);
    const signer = chain.signers[who === "alice" ? 1 : 2];
    // A test wallet is a plain key, so a batch is played out call by call, as the smart wallet would.
    let calls;
    if (c.abiFunctionSignature.startsWith("executeBatch")) {
      calls = c.abiParameters[0].map(([to, , data]) => ({ to, data }));
    } else {
      const iface = new ethers.Interface([`function ${c.abiFunctionSignature}`]);
      calls = [{ to: c.contractAddress, data: iface.encodeFunctionData(c.abiFunctionSignature, c.abiParameters) }];
    }
    let receipt;
    for (const call of calls) receipt = await (await signer.sendTransaction(call)).wait();
    lastHash = receipt.hash;
    world.execTxs = [{ id: "s" + ++n, contractAddress: c.contractAddress, txHash: receipt.hash, createDate: new Date().toISOString() }];
  };
  const act = async (who, body) => {
    for (let i = 0; i < 2; i++) {
      const c = await callRoute(challenge, who, body);
      if (c.status !== 200) return c;
      await approvePin(who);
      const r = await callRoute(confirm, who, { step: c.body.step, batched: c.body.batched, name: body.name });
      if (r.status !== 200 || c.body.step === "action") return { ...r, steps: i + 1 };
    }
    return { status: 0, body: {} };
  };
  const positions = async (who) => {
    const res = await savings.GET(new Request("http://test.local", { headers: { authorization: `Bearer tok-${who}` } }));
    return (await res.json()).positions;
  };

  try {
    let r = await act("alice", { action: "deposit", positionId: 0, amountUsdc: "100" });
    check("a first deposit takes one PIN", r.status === 200 && r.steps === 1, r);
    const batch = world.challenges.at(-1);
    const usdcView = new ethers.Contract(USDC, ["function allowance(address,address) view returns (uint256)"], chain.provider);
    check(
      "the wallet calls itself with the approval and the move together",
      batch.contractAddress === A.alice && batch.abiParameters[0].map((x) => x[0]).join() === `${USDC},${VAULT}`,
      batch
    );
    check("no allowance is left behind", (await usdcView.allowance(A.alice, VAULT)) === 0n);
    check("it is recorded from the chain", db.savings_movements[0]?.type === "deposit" && db.savings_movements[0]?.amount_usdc === 100, db.savings_movements);
    r = await callRoute(confirm, "alice", { step: "action" });
    check("replaying the confirm records nothing more", r.status !== 200 && db.savings_movements.length === 1, r);

    r = await act("alice", { action: "open-lock", name: "Rent", duration: "1mo", amountUsdc: "200" });
    check("a lock opens with its name", r.status === 200 && db.savings_positions[0]?.name === "Rent" && db.savings_movements[1]?.type === "open", r);
    r = await act("alice", { action: "open-target", name: "Laptop", goalUsdc: "500", targetDate: "2099-01-01", amountUsdc: "0" });
    check("an empty target needs one approval", r.status === 200 && r.steps === 1 && r.body.movement.amount === 0, r);

    let list = await positions("alice");
    check("the list shows Flex, the lock and the target", list.map((p) => `${p.name}:${p.balance}:${p.locked}`).join() === "Flex:100:false,Rent:200:true,Laptop:0:false", list);
    check("another user sees none of it", (await positions("bob")).map((p) => p.balance).join() === "0");

    const before = world.challenges.length;
    for (const [name, body, message] of [
      ["withdrawing a locked balance", { action: "withdraw", positionId: 1, amountUsdc: "1" }, /still locked/],
      ["withdrawing more than saved", { action: "withdraw", positionId: 0, amountUsdc: "101" }, /more than you have/],
      ["saving more than the wallet holds", { action: "deposit", positionId: 0, amountUsdc: "5000" }, /does not have/],
      ["more than 6 decimals", { action: "deposit", positionId: 0, amountUsdc: "1.0000001" }, /6 decimal/],
      ["breaking Flex", { action: "break-lock", positionId: 0 }, /Only a lock/],
    ]) {
      r = await act("alice", body);
      check(`${name} is refused before any PIN`, r.status === 400 && message.test(r.body.error), r);
    }
    check("no challenge was created for refused actions", world.challenges.length === before);

    r = await act("alice", { action: "break-lock", positionId: 1 });
    check("breaking the lock records 196 returned and a 4 penalty", r.body.movement?.amount === 196 && r.body.movement?.fee === 4, r);
    const breakHash = lastHash;
    r = await act("alice", { action: "withdraw", positionId: 0, amountUsdc: "40" });
    check("Flex withdraws", r.status === 200 && r.body.movement.type === "withdraw", r);
    list = await positions("alice");
    check("the broken lock is gone", list.map((p) => p.name).join() === "Flex,Laptop", list);

    // Postgres fills created_at; the fake database does not.
    for (const m of db.savings_movements) m.created_at = new Date().toISOString();
    const { rows } = await loadStatement("alice");
    const totals = summarize(rows);
    check("the statement lists the four money moves", rows.length === 4, rows);
    check("savings moves are not income or spending; the penalty is", totals.moneyIn === 0 && totals.moneyOut === 4 && totals.fees === 4, totals);

    const old = new Date(Date.now() - 3600_000).toISOString();
    const custody = await new ethers.Contract(VAULT, ["function custodyOf(address) view returns (address)"], chain.provider).custodyOf(A.alice);
    const inbound = (hash, source) => ({ id: hash, state: "COMPLETE", txHash: hash, sourceAddress: source, amounts: ["196"], createDate: old });
    world.inbound = [inbound(breakHash, custody), inbound("0xunconfirmed", custody), inbound("0xfaucet", A.bob)];
    await syncInboundTransfers("alice", "w-alice");
    check("money back from savings is not recorded as an outside deposit", (db.payments ?? []).map((p) => p.tx_hash).join() === "0xfaucet", db.payments);

    // Locks and goals are funded from an account, or from Main (the wallet money in no account).
    db.payments = [];
    db.accounts = [{ id: "sav", user_id: "alice", name: "Savings", auto_type: "none", auto_value: 0 }];
    db.account_entries = [{ id: "e1", user_id: "alice", account_id: "sav", amount_usdc: 50, type: "add", created_at: old }];
    world.walletUsdc = 80; // 50 in Savings, 30 in Main
    const held = () => db.account_entries.reduce((sum, e) => sum + Number(e.amount_usdc), 0);
    const viaAccount = async (body) => {
      for (let i = 0; i < 2; i++) {
        const c = await callRoute(challenge, "alice", body);
        if (c.status !== 200) return c;
        await approvePin("alice");
        const done = await callRoute(confirm, "alice", { step: c.body.step, batched: c.body.batched, name: body.name, accountId: body.accountId });
        if (done.status !== 200 || c.body.step === "action") return done;
      }
    };
    const lock = { action: "open-lock", name: "Fees", duration: "10m" };

    const asked = world.challenges.length;
    r = await viaAccount({ ...lock, amountUsdc: "51", accountId: "sav" });
    check("locking more than Savings holds is refused before any PIN", r.status === 400 && /Savings does not hold/.test(r.body.error), r);
    r = await viaAccount({ ...lock, amountUsdc: "31", accountId: null });
    check("locking more than Main holds is refused before any PIN", r.status === 400 && /Main does not hold/.test(r.body.error), r);
    check("neither asked for a PIN", world.challenges.length === asked);

    r = await viaAccount({ ...lock, amountUsdc: "20", accountId: "sav" });
    check("a lock funded from Savings comes out of Savings", r.status === 200 && r.body.accountUpdated && held() === 30, [r, db.account_entries]);
    r = await viaAccount({ ...lock, amountUsdc: "10", accountId: null });
    check("a lock funded from Main leaves accounts alone", r.status === 200 && held() === 30, [r, db.account_entries]);
    r = await viaAccount({ action: "break-lock", positionId: r.body.movement.positionId, accountId: "sav" });
    check("money coming back goes to the account chosen", r.status === 200 && held() === 39.8, [r, db.account_entries]);
  } finally {
    await report(t);
  }
});
