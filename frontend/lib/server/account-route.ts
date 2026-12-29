import { NextResponse } from "next/server";
import { getAuthedUser } from "@/lib/supabase";
import { AccountError } from "@/lib/server/accounts";

type User = NonNullable<Awaited<ReturnType<typeof getAuthedUser>>>;

/** Signs the caller in and turns a refused account action into a 400 with its reason. */
export async function accountRoute(req: Request, run: (user: User, body: Record<string, any>) => Promise<object>) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = req.method === "GET" || req.method === "DELETE" ? {} : await req.json().catch(() => ({}));
    return NextResponse.json(await run(user, body ?? {}));
  } catch (e) {
    if (e instanceof AccountError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("Account request failed:", e);
    return NextResponse.json({ error: "Something went wrong with your accounts" }, { status: 500 });
  }
}
