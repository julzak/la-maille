// Progression KnitMode côté compte (table public.knitting_progress, RLS).
// Le localStorage reste la source immédiate ; le serveur permet de retrouver
// la progression sur un autre appareil et de mesurer les retours pendant le tricot.
import { createClient } from "@/lib/supabase/client";
import type { KnittingProgress } from "@/hooks/usePatternParsing";

export async function fetchServerProgress(
  userId: string,
  patternId: string
): Promise<KnittingProgress | null> {
  try {
    const { data, error } = await createClient()
      .from("knitting_progress")
      .select("progress")
      .eq("user_id", userId)
      .eq("pattern_id", patternId)
      .maybeSingle();
    if (error || !data) return null;
    return data.progress as KnittingProgress;
  } catch {
    return null;
  }
}

export async function pushServerProgress(
  userId: string,
  progress: KnittingProgress
): Promise<void> {
  try {
    await createClient()
      .from("knitting_progress")
      .upsert(
        { user_id: userId, pattern_id: progress.patternId, progress },
        { onConflict: "user_id,pattern_id" }
      );
  } catch {
    // Hors ligne ou session expirée : le localStorage garde la progression.
  }
}

/** Garde la progression la plus récente (lastUpdated ISO) des deux sources. */
export function mostRecent(
  local: KnittingProgress | null,
  server: KnittingProgress | null
): { progress: KnittingProgress | null; from: "local" | "server" | null } {
  if (!local && !server) return { progress: null, from: null };
  if (!server) return { progress: local, from: "local" };
  if (!local) return { progress: server, from: "server" };
  return server.lastUpdated > local.lastUpdated
    ? { progress: server, from: "server" }
    : { progress: local, from: "local" };
}
