"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Trash2, Loader2, Eye, Copy, ExternalLink, Globe } from "lucide-react";
import { toast } from "sonner";
import { trackEvent } from "@/lib/analytics";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useTranslation } from "@/lib/i18n";
import { useLaMailleStore } from "@/lib/store";
import type { SavedPatternSummary, GeneratedPattern } from "@/lib/types";

interface PatternCardProps {
  pattern: SavedPatternSummary;
  onDelete?: (id: string) => void;
}

export function PatternCard({ pattern, onDelete }: PatternCardProps) {
  const { t, language } = useTranslation();
  const router = useRouter();
  const { setPattern } = useLaMailleStore();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Publication (BRIEF-03). `is_public === undefined` = colonnes absentes
  // en DB (migration non appliquee) : le toggle est masque.
  const publicSharingAvailable = pattern.is_public !== undefined;
  const [isPublic, setIsPublic] = useState(pattern.is_public === true);
  const [publicSlug, setPublicSlug] = useState<string | null>(
    pattern.public_slug ?? null
  );
  const [isTogglingPublic, setIsTogglingPublic] = useState(false);
  const [showPublicDialog, setShowPublicDialog] = useState(false);

  const publicUrl =
    publicSlug && typeof window !== "undefined"
      ? `${window.location.origin}/patron/p/${publicSlug}`
      : null;

  const updateVisibility = async (makePublic: boolean) => {
    setIsTogglingPublic(true);
    try {
      const response = await fetch(`/api/patterns/${pattern.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_public: makePublic }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (data.code === "MIGRATION_REQUIRED") {
          toast.error(t("publicToggle.unavailable"));
        } else {
          toast.error(t("publicToggle.error"));
        }
        return;
      }

      setIsPublic(data.is_public);
      setPublicSlug(data.public_slug ?? null);
      toast.success(
        data.is_public
          ? t("publicToggle.published")
          : t("publicToggle.unpublished")
      );
    } catch (error) {
      console.error("Error updating pattern visibility:", error);
      toast.error(t("publicToggle.error"));
    } finally {
      setIsTogglingPublic(false);
    }
  };

  const handlePublicToggle = (checked: boolean) => {
    if (isTogglingPublic) return;
    if (checked) {
      // Consentement explicite : dialog d'explication avant publication.
      setShowPublicDialog(true);
    } else {
      updateVisibility(false);
    }
  };

  const handleCopyPublicUrl = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success(t("publicToggle.copied"));
    } catch {
      toast.error(t("publicToggle.error"));
    }
  };

  const formattedDate = new Date(pattern.created_at).toLocaleDateString(
    language === "fr" ? "fr-FR" : "en-US",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    }
  );

  const knownTypes = ["pull", "cardigan", "gilet", "bonnet", "autre"];
  const garmentTypeKey = `garment.${knownTypes.includes(pattern.garment_type) ? pattern.garment_type : "unknown"}` as "garment.pull" | "garment.cardigan" | "garment.gilet" | "garment.bonnet" | "garment.autre" | "garment.unknown";
  const garmentLabel = t(garmentTypeKey);

  const handleDelete = async () => {
    setIsDeleting(true);
    setShowDeleteDialog(false);

    try {
      const response = await fetch(`/api/patterns/${pattern.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete");
      }

      toast.success(t("savedPatterns.deleted"));
      onDelete?.(pattern.id);
    } catch (error) {
      console.error("Error deleting pattern:", error);
      toast.error(t("savedPatterns.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleView = async () => {
    trackEvent("saved_pattern_open");
    setIsLoading(true);

    try {
      const response = await fetch(`/api/patterns/${pattern.id}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to load pattern");
      }

      const fullPattern = data.pattern.pattern_data as GeneratedPattern;

      // Hydrate the store with the pattern data
      setPattern(fullPattern, language);

      // If there's a thumbnail, set it as the image preview
      if (pattern.thumbnail_url) {
        // Create a minimal File object for backward compatibility
        const fakeFile = new File([], "saved-pattern.jpg", { type: "image/jpeg" });
        // We need to update the store to set the image preview
        useLaMailleStore.setState({
          imagePreview: pattern.thumbnail_url,
          imageFile: fakeFile,
          imageName: "saved-pattern.jpg",
          imageType: "image/jpeg",
        });
      }

      // Navigate to the pattern page
      router.push("/patron");
    } catch (error) {
      console.error("Error loading pattern:", error);
      toast.error(t("savedPatterns.loadError"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="overflow-hidden group hover:shadow-md transition-shadow">
      {/* Thumbnail */}
      <div className="relative aspect-square bg-muted">
        {pattern.thumbnail_url ? (
          <Image
            src={pattern.thumbnail_url}
            alt={pattern.name || garmentLabel}
            fill
            className="object-cover"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <span className="text-4xl">🧶</span>
          </div>
        )}

        {/* Overlay on hover */}
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <Button
            onClick={handleView}
            disabled={isLoading}
            className="gap-2"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            {t("savedPatterns.view")}
          </Button>
        </div>
      </div>

      <CardContent className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <Badge variant="secondary" className="mb-1">
              {garmentLabel}
            </Badge>
            {pattern.name && (
              <p className="font-medium truncate text-sm">{pattern.name}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {formattedDate}
            </p>
          </div>
        </div>

        {/* Publication (BRIEF-03) : toggle "Rendre public" + URL publique */}
        {publicSharingAvailable && (
          <div className="mt-3 pt-3 border-t space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                {t("publicToggle.label")}
              </span>
              {isTogglingPublic ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : (
                <Switch
                  checked={isPublic}
                  onCheckedChange={handlePublicToggle}
                  aria-label={t("publicToggle.label")}
                />
              )}
            </div>

            {isPublic && publicUrl && (
              <div className="flex items-center gap-1">
                <p
                  className="flex-1 min-w-0 truncate text-xs text-muted-foreground font-mono"
                  title={publicUrl}
                >
                  /patron/p/{publicSlug}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 shrink-0"
                  onClick={handleCopyPublicUrl}
                  aria-label={t("publicToggle.copyLink")}
                  title={t("publicToggle.copyLink")}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 shrink-0"
                  asChild
                >
                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("publicToggle.viewPage")}
                    title={t("publicToggle.viewPage")}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>

      <CardFooter className="p-3 pt-0 flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={handleView}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            t("savedPatterns.view")
          )}
        </Button>

        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              disabled={isDeleting}
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("savedPatterns.deleteConfirm")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("savedPatterns.deleteConfirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <Button
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {t("savedPatterns.delete")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardFooter>

      {/* Consentement explicite avant publication (BRIEF-03) */}
      <AlertDialog open={showPublicDialog} onOpenChange={setShowPublicDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("publicToggle.confirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("publicToggle.confirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <Button
              onClick={() => {
                setShowPublicDialog(false);
                updateVisibility(true);
              }}
            >
              {t("publicToggle.confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
