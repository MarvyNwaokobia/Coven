import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { autoSaveReady, rulesOf, runAutoSaves } from "@/lib/server/auto-save";
import { listPositions, savingsVaultAddress } from "@/lib/server/savings";

/** GET /api/savings - the user's savings, read from SavingsVault, with the names from the database. */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const vault = savingsVaultAddress();
  if (!vault) return NextResponse.json({ available: false, positions: [] });
  if (!user.wallet_address) return NextResponse.json({ error: "Wallet not set up yet" }, { status: 400 });

  try {
    // Nothing runs the daily job on a developer's computer, so looking at the screen makes what is due.
    if (process.env.NODE_ENV === "development") {
      await runAutoSaves({ userId: user.id }).catch((e) => console.error("Could not run auto-save:", e));
    }
    const { data } = await getSupabaseAdmin()
      .from("savings_positions")
      .select("position_id, name, created_at")
      .eq("user_id", user.id)
      .eq("vault", vault);
    const names = new Map((data ?? []).map((p) => [Number(p.position_id), p.name as string]));
    const opened = new Map((data ?? []).map((p) => [Number(p.position_id), p.created_at as string]));
    const [positions, rules, autoSaveOn] = await Promise.all([listPositions(user.wallet_address, names), rulesOf(user.id, vault), autoSaveReady()]);
    return NextResponse.json({
      available: true,
      autoSaveOn,
      positions: positions.map((p) => ({ ...p, openedAt: opened.get(p.id) ?? null, autoSave: rules.get(p.id) ?? null })),
    });
  } catch (e) {
    console.error("Could not load savings:", e);
    return NextResponse.json({ error: "Could not load your savings" }, { status: 502 });
  }
}
