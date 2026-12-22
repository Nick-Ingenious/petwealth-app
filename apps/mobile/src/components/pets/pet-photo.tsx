import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { Plus } from "lucide-react-native";
import { AuthedImage, T } from "@/components/ui";
import { errorMessage, useApi, type PhotoResult } from "@/lib/api";
import { choosePhotoSource, pickPhoto, resizePhoto, type PhotoSource } from "@/lib/photo";
import { colors } from "@/lib/theme";

const MAX_SIDE = 600;

/**
 * 90px pet avatar at the top of the pet form. Shows, in order: the photo the customer chose,
 * the AI breed picture, or the pet's initial. Tapping it picks a photo: on an existing pet
 * (`petId`) it uploads right away; on a new pet it is held (`onNewPhoto`) and saved with the pet.
 * "Remove custom photo (Use AI Avatar)" goes back to the breed picture.
 */
export function PetPhoto({
  petId,
  name,
  species,
  customUrl,
  breedUrl,
  breedPending,
  breedFailed,
  onCustomChange,
  onBreedUrl,
  onNewPhoto,
  onSaved,
}: {
  petId?: string;
  name: string;
  species: "dog" | "cat" | "";
  customUrl: string | null;
  breedUrl: string | null;
  breedPending: boolean;
  breedFailed: boolean;
  onCustomChange: (url: string | null) => void;
  onBreedUrl: (url: string | null) => void;
  /** New pet only: the resized photo (a data URL) to save with the pet. */
  onNewPhoto?: (dataUrl: string | null) => void;
  /** Existing pet: a photo change was saved (refresh lists). */
  onSaved?: () => void;
}) {
  const api = useApi();
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<"photo" | "breed" | null>(null);
  const url = customUrl ?? breedUrl;
  const busy = working !== null || (breedPending && !customUrl);
  const editable = Boolean(petId || onNewPhoto);

  async function choose(source: PhotoSource) {
    setError(null);
    let asset: ImagePickerAsset | null;
    try {
      asset = await pickPhoto(source, { square: true, why: "add a picture of your pet" });
    } catch {
      setError("We could not add that photo. Try another one.");
      return;
    }
    if (!asset) return;
    setWorking("photo");
    try {
      const dataUrl = await resizePhoto(asset, MAX_SIDE);
      if (!petId) {
        onCustomChange(dataUrl);
        onNewPhoto?.(dataUrl);
        return;
      }
      const res = await api.put<PhotoResult>(`pets/${petId}/photo`, { dataUrl });
      onCustomChange(res.photoUrl);
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error && e.message === "no image data" ? "We could not add that photo. Try another one." : errorMessage(e));
    } finally {
      setWorking(null);
    }
  }

  async function switchToAiAvatar() {
    if (!petId) {
      onCustomChange(null);
      onNewPhoto?.(null);
      return;
    }
    setError(null);
    setWorking("breed");
    try {
      const res = await api.del<PhotoResult>(`pets/${petId}/photo`);
      onCustomChange(null);
      onBreedUrl(res.photoUrl);
      onSaved?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(null);
    }
  }

  const tint = species === "cat" ? { bg: "#FBF1DF", fg: "#8A6321" } : { bg: "#F2ECFF", fg: colors.violet };
  const status =
    working === "photo"
      ? "Adding photo"
      : working === "breed" || (breedPending && !customUrl)
        ? "Adding breed image"
        : breedFailed && !url
          ? "Breed image unavailable."
          : !petId && onNewPhoto && !customUrl
            ? "Tap to add a photo"
            : "";

  const circle = (
    <View style={[styles.circle, { backgroundColor: tint.bg }]}>
      {url ? (
        url.startsWith("data:") ? (
          <Image source={{ uri: url }} style={[StyleSheet.absoluteFill, { borderRadius: 45 }]} contentFit="cover" />
        ) : (
          <AuthedImage path={url} style={[StyleSheet.absoluteFill, { borderRadius: 45 }]} />
        )
      ) : (
        <T weight="semibold" size={26} color={tint.fg}>
          {(name.trim()[0] ?? "").toUpperCase()}
        </T>
      )}
      {editable ? (
        <View style={styles.badge}>{busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Plus size={16} color={colors.ink} />}</View>
      ) : busy ? (
        <View style={[StyleSheet.absoluteFill, styles.overlay]}>
          <ActivityIndicator color={colors.violet} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      {editable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={customUrl ? `Change ${name || "your pet"}'s photo` : `Add a photo of ${name || "your pet"}`}
          disabled={working !== null}
          onPress={() => choosePhotoSource(choose)}
        >
          {circle}
        </Pressable>
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {circle}
        </View>
      )}
      {status ? (
        <T accessibilityLiveRegion="polite" size={14} color={colors.zinc500}>
          {status}
        </T>
      ) : null}
      {customUrl && working === null ? (
        <Pressable accessibilityRole="button" onPress={switchToAiAvatar} hitSlop={8}>
          <T size={14} color={colors.violet} style={{ textDecorationLine: "underline" }}>
            Remove custom photo (Use AI Avatar)
          </T>
        </Pressable>
      ) : null}
      {error ? (
        <T accessibilityRole="alert" size={14} color="#9C3535" style={{ textAlign: "center" }}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { width: 90, height: 90, borderRadius: 45, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  overlay: { borderRadius: 45, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" },
});
