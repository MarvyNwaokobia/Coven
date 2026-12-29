// Scam requests: new people are flagged, and blocking declines and stops further requests.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { callRoute, installFakes, load } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const blocks = await load("app/api/blocks/route.ts");
const requests = await load("app/api/payments/request/route.ts");
const { owedFor } = await load("lib/server/owed.ts");
const later = new Date(Date.now() + 86_400_000).toISOString();
const ask = (id, from) => ({ id, from_user_id: from, to_user_id: "ada", amount_usdc: 2, status: "pending", expires_at: later, created_at: later });

beforeEach(() => {
  reset();
  world.missingTables = [];
  db.users = ["ada", "bob", "mal"].map((id) => ({ id, username: id }));
  db.payments = [{ id: "p1", from_user_id: "ada", to_user_id: "bob", status: "completed" }];
  db.payment_requests = [ask("r1", "bob"), ask("r2", "mal"), ask("r3", "mal")];
});

test("flags a requester you have never paid", async () => {
  const known = Object.fromEntries((await owedFor("ada")).byYou.map((o) => [o.username, o.known]));
  assert.deepEqual(known, { bob: true, mal: false });
});

test("blocking declines what they asked, tells them nothing and stops new requests", async () => {
  assert.equal((await callRoute(blocks, "ada", { requestId: "r2" })).status, 200);
  assert.deepEqual(db.payment_requests.map((r) => r.status), ["pending", "rejected", "rejected"]);
  assert.equal(db.activity.length, 0);
  const again = await callRoute(requests, "mal", { toUsername: "ada", amountUsdc: 2 });
  assert.equal(again.status, 403);
  assert.equal(db.payment_requests.length, 3);
  await callRoute(blocks, "ada", { unblock: "mal" });
  assert.equal(db.blocks.length, 0);
});

test("reporting alone blocks and declines nothing, and saying it twice keeps one report", async () => {
  db.reports = [];
  assert.equal((await callRoute(blocks, "ada", { requestId: "r2", block: false, reason: "Spam" })).status, 200);
  assert.equal((await callRoute(blocks, "ada", { requestId: "r2", block: false, reason: "Scam" })).status, 200);
  assert.deepEqual(db.payment_requests.map((r) => r.status), ["pending", "pending", "pending"]);
  assert.equal((db.blocks ?? []).length, 0);
  assert.deepEqual(db.reports.map((r) => [r.reported_id, r.reason]), [["mal", "Scam"]]);
});

test("blocking alone declines and blocks, and tells the team nothing", async () => {
  db.reports = [];
  assert.equal((await callRoute(blocks, "ada", { requestId: "r2", report: false })).status, 200);
  assert.deepEqual(db.payment_requests.map((r) => r.status), ["pending", "rejected", "rejected"]);
  assert.equal(db.blocks.length, 1);
  assert.equal(db.reports.length, 0);
  assert.equal((await callRoute(blocks, "ada", { requestId: "r1", report: false, block: false })).status, 400);
});

test("says when a report could not be sent", async () => {
  world.missingTables = ["reports"];
  assert.match((await callRoute(blocks, "ada", { requestId: "r2", block: false })).body.error, /could not be sent/);
});

test("only the person asked can block from a request", async () => {
  assert.equal((await callRoute(blocks, "bob", { requestId: "r2" })).status, 400);
  assert.equal(db.blocks.length, 0);
});

test("says so before the database is ready, and leaves the request", async () => {
  world.missingTables = ["blocks"];
  assert.match((await callRoute(blocks, "ada", { requestId: "r2" })).body.error, /not switched on/);
  assert.equal(db.payment_requests[1].status, "pending");
});

const { safetyFor } = await load("lib/server/safety.ts");
const { imitates } = await load("lib/safety.ts");
const create = await load("app/api/circles/create/route.ts");
const invites = await load("app/api/circles/invites/route.ts");

test("spots names made to look like someone you pay", () => {
  assert.equal(imitates("bay0", ["bayo"]), "bayo");
  assert.equal(imitates("chinleo", ["chinelo"]), "chinelo");
  assert.equal(imitates("ada_", ["ada"]), "ada");
  assert.equal(imitates("bayo", ["bayo"]), null);
  assert.equal(imitates("tunde", ["bayo", "chinelo"]), null);
});

test("warns only for a reason", async () => {
  db.users.push({ id: "fake", username: "b0b", created_at: new Date().toISOString() });
  db.blocks = [{ user_id: "bob", blocked_id: "fake" }];
  const map = await safetyFor("ada", ["bob", "mal", "fake"]);
  assert.deepEqual(map.get("bob"), { known: true, warnings: [] });
  assert.deepEqual(map.get("mal"), { known: false, warnings: [] });
  assert.equal(map.get("fake").warnings.length, 3);
});

test("a stranger gets one waiting request at a time", async () => {
  const { status, body } = await callRoute(requests, "mal", { toUsername: "ada", amountUsdc: 2 });
  assert.equal(status, 429);
  assert.match(body.error, /already have a request waiting/);
});

test("nobody joins a circle until they accept", async () => {
  await callRoute(create, "mal", { name: "Trip", memberUsernames: ["ada", "bob"] });
  const [circle] = db.circles;
  assert.deepEqual(db.circle_members.map((m) => m.user_id), ["mal"]);
  assert.equal(db.circle_invites.length, 2);
  assert.equal((await callRoute(invites, "ada", { circleId: circle.id, accept: true })).status, 200);
  await callRoute(invites, "bob", { circleId: circle.id, accept: false });
  assert.deepEqual(db.circle_members.map((m) => m.user_id), ["mal", "ada"]);
  assert.equal(db.circle_invites.length, 0);
});

test("someone you blocked cannot invite you, and no one is added while invitations are off", async () => {
  db.blocks = [{ user_id: "ada", blocked_id: "mal" }];
  await callRoute(create, "mal", { name: "Trip", memberUsernames: ["ada"] });
  assert.equal((db.circle_invites ?? []).length, 0);
  world.missingTables = ["circle_invites"];
  assert.equal((await callRoute(create, "mal", { name: "Two", memberUsernames: ["bob"] })).status, 503);
  assert.equal(db.circles.length, 1);
});

const inviteRoute = await load("app/api/circles/[id]/invite/route.ts");
const leaveRoute = await load("app/api/circles/[id]/leave/route.ts");

const circle = () => {
  db.circles = [{ id: "c1", name: "Trip" }];
  db.circle_members = [{ circle_id: "c1", user_id: "ada" }, { circle_id: "c1", user_id: "bob" }];
};

test("a member can invite more, an outsider cannot, and no one twice", async () => {
  circle();
  const ask = (who, names) => callRoute(inviteRoute, who, { usernames: names }, { id: "c1" });
  assert.equal((await ask("mal", ["ada"])).status, 400);
  assert.equal((await ask("ada", ["@mal", "bob"])).body.invited, 1);
  assert.equal((await ask("bob", ["mal"])).status, 400);
  assert.deepEqual(db.circle_invites.map((i) => i.user_id), ["mal"]);
  assert.equal(db.circle_members.length, 2);
});

test("leaving waits while a split or goal depends on you", async () => {
  circle();
  const leave = () => callRoute(leaveRoute, "bob", {}, { id: "c1" });
  db.splits = [{ id: "s1", circle_id: "c1", creator_id: "ada", status: "open" }];
  db.split_members = [{ split_id: "s1", user_id: "bob", paid: false }];
  assert.match((await leave()).body.error, /split/);
  db.splits[0].status = "complete";
  db.circle_goals = [{ id: "g1", circle_id: "c1", status: "open" }];
  db.goal_members = [{ goal_id: "g1", user_id: "bob" }];
  assert.match((await leave()).body.error, /goal/);
  db.circle_goals[0].status = "withdrawn";
  assert.equal((await leave()).status, 200);
  assert.deepEqual(db.circle_members.map((m) => m.user_id), ["ada"]);
});

test("declining can carry a reason, which the other person reads in their alert", async () => {
  const reject = await load("app/api/payments/[requestId]/reject/route.ts");
  const { toNotification } = await load("lib/server/notifications.ts");
  const decline = (id, body) => callRoute(reject, "ada", body, { requestId: id });
  const told = (id) => toNotification({ ...db.activity.find((a) => a.reference_id === id && a.type === "request_rejected"), actor: { username: "ada" } }).body;

  assert.equal((await decline("r1", { reason: "x".repeat(101) })).status, 400);
  assert.equal(db.payment_requests[0].status, "pending");
  assert.equal((await decline("r1", { reason: "  Already   paid " })).status, 200);
  assert.match(told("r1"), /declined your request for \$2\.00\. Reason: “Already paid”$/);
  assert.equal((await decline("r2", {})).status, 200);
  assert.match(told("r2"), /for \$2\.00$/);
});

test("a block leaves a report that only the team can read, and unblocking keeps it", async () => {
  process.env.ADMIN_EMAILS = "team@coven.test";
  db.users.push({ id: "boss", username: "boss", email: "team@coven.test" }, { id: "fake", username: "fake", email: "team@coven.test", providers: ["email"] });
  db.reports = [];
  const team = await load("app/api/admin/reports/route.ts");
  const get = async (who) => {
    const res = await team.GET(new Request("http://test.local", { headers: { authorization: `Bearer tok-${who}` } }));
    return { status: res.status, body: await res.json() };
  };

  await callRoute(blocks, "ada", { requestId: "r2", reason: "Scam" });
  await callRoute(blocks, "ada", { unblock: "mal" });
  assert.equal((await get("ada")).status, 404);
  assert.equal((await get("fake")).status, 404);
  const [person] = (await get("boss")).body.people;
  assert.deepEqual([person.username, person.open, person.reports[0].reason, person.reports[0].by], ["mal", 1, "Scam", "ada"]);
  assert.match(person.reports[0].context, /^Asked them for \$2\.00/);

  assert.equal((await callRoute(team, "ada", { reviewed: [person.reports[0].id] })).status, 404);
  assert.equal((await callRoute(team, "boss", { reviewed: [person.reports[0].id] })).status, 200);
  assert.equal((await get("boss")).body.people[0].open, 0);
  delete process.env.ADMIN_EMAILS;
});

test("a suspended account cannot ask for anything, and restoring it undoes that", async () => {
  process.env.ADMIN_EMAILS = "team@coven.test";
  db.users.push({ id: "boss", username: "boss", email: "team@coven.test" });
  db.circle_invites = [{ circle_id: "c1", user_id: "bob", invited_by: "mal" }];
  db.circle_members = [{ circle_id: "c1", user_id: "mal" }];
  const team = await load("app/api/admin/reports/route.ts");
  const circles = await load("app/api/circles/[id]/invite/route.ts");
  const { teamIds } = await load("lib/server/admin.ts");
  assert.deepEqual(await teamIds(), ["boss"]);

  assert.equal((await callRoute(team, "ada", { suspend: "mal" })).status, 404);
  assert.equal((await callRoute(team, "boss", { suspend: "boss" })).status, 400);
  assert.equal((await callRoute(team, "boss", { suspend: "mal" })).status, 200);
  assert.deepEqual(db.payment_requests.map((r) => r.status), ["pending", "cancelled", "cancelled"]);
  assert.equal(db.circle_invites.length, 0);
  assert.equal((await callRoute(requests, "mal", { toUsername: "bob", amountUsdc: 2 })).status, 403);
  assert.equal((await callRoute(circles, "mal", { usernames: ["bob"] }, { id: "c1" })).status, 400);

  assert.equal((await callRoute(team, "boss", { restore: "mal" })).status, 200);
  assert.equal((await callRoute(requests, "mal", { toUsername: "bob", amountUsdc: 2 })).status, 200);
  delete process.env.ADMIN_EMAILS;
});
