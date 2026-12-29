// "Sent to before" lists each person once, the latest first, and only people you paid.
import { test } from "node:test";
import { installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const { GET } = await load("app/api/users/recent/route.ts");

test("people sent to before", async (t) => {
  const { check, report } = makeChecker();
  reset();
  db.users = ["alice", "bob", "chi", "dee"].map((id) => ({ id, username: id }));
  const pay = (from, to, day, status = "completed") =>
    db.payments.push({ from_user_id: from, to_user_id: to, status, created_at: `2026-01-${day}T00:00:00Z` });
  const names = async () => {
    const res = await GET(new Request("http://test.local", { headers: { authorization: "Bearer tok-alice" } }));
    return (await res.json()).users.map((u) => u.username).join();
  };

  try {
    db.payments = [];
    check("nobody yet", (await names()) === "");
    pay("alice", "bob", "01");
    pay("alice", "chi", "02");
    pay("alice", "bob", "03");
    pay("alice", "dee", "04", "failed");
    pay("dee", "alice", "05");
    check("latest first, once each, only completed payments of yours", (await names()) === "bob,chi", await names());
  } finally {
    await report(t);
  }
});
