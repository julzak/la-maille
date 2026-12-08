"use client";

// Sauvegarde automatique du patron affiché pour un utilisateur connecté
// (rétention, 2026-12-08). Un patron = une ligne saved_patterns par visite de
// /patron : une régénération dans la même visite (langue, ajustements) met à
// jour cette ligne au lieu d'en créer une nouvelle.
import { useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/lib/auth-store";
import { createClient } from "@/lib/supabase/client";
import { trackEvent } from "@/lib/analytics";
import type { GeneratedPattern } from "@/lib/types";

export function useAutoSavePattern(
  pattern: GeneratedPattern | null,
  imagePreview: string | null
): string | null {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const rowId = useRef<string | null>(null);
  const lastPatternId = useRef<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!userId || !pattern) return;
    if (lastPatternId.current === pattern.id) return;
    lastPatternId.current = pattern.id;
    const current = pattern;

    // Les appels sont chaînés : une régénération pendant un POST en cours
    // attend son id pour mettre à jour la bonne ligne.
    queue.current = queue.current.then(async () => {
      try {
        if (rowId.current) {
          await createClient()
            .from("saved_patterns")
            .update({
              pattern_id: current.id,
              pattern_data: current as never,
              garment_type: current.analysis.garment.type,
            })
            .eq("id", rowId.current);
          return;
        }
        const response = await fetch("/api/patterns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pattern_id: current.id,
            name: null,
            thumbnail_url: imagePreview || null,
            pattern_data: current,
            garment_type: current.analysis.garment.type,
          }),
        });
        const data = await response.json();
        const id: string | null = response.ok
          ? data.pattern?.id ?? null
          : data.code === "ALREADY_EXISTS"
            ? data.id ?? null
            : null;
        if (!id) return;
        rowId.current = id;
        setSavedId(id);
        if (response.ok) {
          trackEvent("auto_save_pattern", {
            garment_type: current.analysis.garment.type,
          });
        }
      } catch {
        // Échec silencieux : le bouton de sauvegarde manuelle reste disponible.
        lastPatternId.current = null;
      }
    });
    // imagePreview est lu au moment du premier enregistrement seulement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, pattern]);

  return savedId;
}
