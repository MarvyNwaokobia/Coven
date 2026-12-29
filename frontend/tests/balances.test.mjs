// The balance shown beside each history line is the chain's figure just after that transaction.
import { after, test } from "node:test";
import { load, makeChecker, installFakes } from "./helpers/fakes.mjs";
import { ethers, foundryAvailable, SKIP_REASON, startChain } from "./helpers/chain.mjs";

const skip = foundryAvailable() ? false : SKIP_REASON;
installFakes();

let chain, USDC;
if (!skip) {
  chain = await startChain();
  after(() => chain.stop());
  USDC = await chain.deploy("MockUSDC.sol", "MockUSDC");
  Object.assign(process.env, { ARC_RPC_URL: chain.rpc, ARC_USDC_ADDRESS: USDC });
}
const { withBalances } = await load("lib/server/balances.ts");

test("balance after each transaction", { skip }, async (t) => {
  const { check, report } = makeChecker();
  try {
    const [, alice, bob] = chain.addresses;
    const abi = ["function mint(address,uint256)", "function transfer(address,uint256) returns (bool)"];
    const send = async (signer, fn, to, amount) =>
      (await (await new ethers.Contract(USDC, abi, chain.signers[signer])[fn](to, amount)).wait()).hash;
    const rows = [
      await send(0, "mint", alice, 100_000_000n),
      await send(1, "transfer", bob, 30_000_000n),
      await send(0, "mint", alice, 5_000_000n),
    ].map((txHash) => ({ txHash, status: "completed" }));
    rows.push({ txHash: null, status: "completed" }, { txHash: rows[0].txHash, status: "failed" });

    const shown = (await withBalances(alice, rows)).map((r) => r.balanceAfter);
    check("each line has the balance left at that time", shown.join() === "100,70,75,,", shown);
    check("no wallet, no figures", (await withBalances(null, rows)).every((r) => r.balanceAfter === null));
  } finally {
    await report(t);
  }
});
