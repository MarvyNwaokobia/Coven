// Personal details are saved privately, and "only my salary" decides which payments fill accounts.
import { test } from "node:test";
import { installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();

const profile = await load("app/api/profile/route.ts");
const accounts = await load("app/api/accounts/route.ts");

const call = async (handler, who, method, body) => {
  const res = await handler(
    new Request("http://test.local", {
      method,
      headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    }),
    { params: Promise.resolve({}) }
  );
  return { status: res.status, body: await res.json() };
};

test("profile and salary rule", async (t) => {
  const { check, report } = makeChecker();
  reset();
  db.users = [{ id: "alice", username: "alice", circle_wallet_id: "w-alice", wallet_address: "0xalice" }];
  world.walletUsdc = 1000;
  // Arrived after the rule was set up, and before anything the test does next.
  const recently = () => new Date(Date.now() - 30_000).toISOString();
  const incoming = (id, amount) =>
    db.payments.push({ id, from_user_id: "bob", to_user_id: "alice", amount_usdc: amount, status: "completed", created_at: recently() });
  const family = async () => (await call(accounts.GET, "alice", "GET")).body.accounts.find((a) => a.name === "Family").balance;
  const save = (body) => call(profile.PUT, "alice", "PUT", body);

  try {
    let r = await save({ salaryOnly: true });
    check("the salary rule needs an amount", r.status === 400 && /salary amount/.test(r.body.error), r);
    r = await save({ gender: "Robot" });
    check("gender comes from the list", r.status === 400, r);

    r = await save({ fullName: "Alice" });
    check("the necessary fields are asked for", r.status === 400 && /Phone number, Country/.test(r.body.error), r);
    const needed = { phone: "+234 8012345678", country: "Nigeria", incomeSource: "Salary" };
    r = await save({ ...needed, fullName: "Alice", phone: "08012345678" });
    check("a phone number carries its country code", r.status === 400 && /country code/.test(r.body.error), r);

    r = await save({ ...needed, fullName: "  Alice   A ", salary: "500", salaryOnly: true, displayName: "Ali", bio: "hi" });
    check("details are saved", r.status === 200 && db.profile_details[0].full_name === "Alice A", r);
    check("only the public fields reach the users table", db.users[0].display_name === "Ali" && !("full_name" in db.users[0]));
    await save({ ...needed, fullName: "Alice B", salary: "500", salaryOnly: true });
    check("saving again changes the same row", db.profile_details.length === 1 && db.profile_details[0].full_name === "Alice B");

    await call(accounts.GET, "alice", "GET");
    Object.assign(db.accounts.find((a) => a.name === "Family"), { auto_type: "percent", auto_value: 10, auto_since: new Date(Date.now() - 60_000).toISOString() });
    incoming("gift", 40);
    check("a small payment stays in Main", (await family()) === 0);
    incoming("pay", 500);
    check("the salary is split", (await family()) === 50);

    await save({ ...needed, fullName: "Alice B", salary: "500", salaryOnly: false });
    check("turning the rule off does not reach back to earlier payments", (await family()) === 50);
  } finally {
    await report(t);
  }
});

test("country codes join and split", async () => {
  const { joinPhone, splitPhone, DIAL_CODES } = await load("lib/dialCodes.ts");
  const { DISPLAY_CURRENCIES } = await load("lib/currency.ts");
  const assert = (await import("node:assert/strict")).default;
  assert.equal(joinPhone("NG", "0801 234 5678"), "+234 8012345678");
  assert.equal(joinPhone("GB", ""), "");
  assert.deepEqual(splitPhone("+44 7700900123"), { country: "GB", number: "7700900123" });
  assert.deepEqual(splitPhone("+1 4155550100"), { country: "US", number: "4155550100" });
  const have = new Set(DIAL_CODES.map((d) => d.country));
  assert.deepEqual(DISPLAY_CURRENCIES.flatMap((c) => c.countries).filter((c) => !have.has(c)), []);
});
