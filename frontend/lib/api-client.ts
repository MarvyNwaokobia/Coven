"use client";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { getSupabaseBrowser } from "./supabase";
import { clearHome } from "./homeCache";
import { clearCache } from "./useCached";

/**
 * The server would not take our sign-in. Gets a fresh one; if it has been ended (signed out
 * everywhere, say), clears this device and asks them to sign in, rather than failing on every screen.
 * Returns a new token to try again with, or null. A poor connection ends nothing.
 */
async function renewSignIn(): Promise<string | null> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase.auth.refreshSession();
  if (data.session) return data.session.access_token;
  if (error && !isAuthRetryableFetchError(error)) {
    clearHome();
    clearCache();
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    window.location.replace("/signup?ended=1");
  }
  return null;
}

/** Fetch wrapper for our API routes - attaches the Supabase access token. */
export async function api<T = unknown>(
  path: string,
  init?: RequestInit & { json?: unknown }
): Promise<T> {
  const supabase = getSupabaseBrowser();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const send = (bearer?: string) =>
    fetch(path, {
      ...init,
      method: init?.json ? init.method ?? "POST" : init?.method ?? "GET",
      headers: {
        ...(init?.json ? { "Content-Type": "application/json" } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...(init?.headers ?? {}),
      },
      body: init?.json ? JSON.stringify(init.json) : init?.body,
    });

  let res = await send(token);
  // Refused before anything was done, so it is safe to send once more.
  if (res.status === 401 && token) {
    const fresh = await renewSignIn();
    if (fresh) res = await send(fresh);
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

/**
 * Download a file from one of our API routes. A plain link cannot carry the access token, so fetch it
 * with the token and hand the browser the bytes.
 */
export async function apiDownload(path: string): Promise<void> {
  const supabase = getSupabaseBrowser();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Download failed (${res.status})`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "coven-statement.csv";
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
