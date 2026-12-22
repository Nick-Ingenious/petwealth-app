import { ActionSheetIOS, Alert, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

export type PhotoSource = "camera" | "library";

/** Shrink to at most `maxSide` on the long side and re-encode as JPEG (a data URL), so uploads stay small (as the portal does). */
export async function resizePhoto(asset: ImagePicker.ImagePickerAsset, maxSide: number, compress = 0.8): Promise<string> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > maxSide) {
    ctx.resize(asset.width >= asset.height ? { width: maxSide } : { height: maxSide });
  }
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
  if (!out.base64) throw new Error("no image data");
  return `data:image/jpeg;base64,${out.base64}`;
}

/** Take or pick one photo. Null when the customer cancels or access is off (`why` finishes that message). */
export async function pickPhoto(source: PhotoSource, { square = false, why }: { square?: boolean; why: string }): Promise<ImagePicker.ImagePickerAsset | null> {
  const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert(
      source === "camera" ? "Camera access is off" : "Photo access is off",
      `Turn on ${source === "camera" ? "camera" : "photo"} access for Petwealth in Settings to ${why}.`,
    );
    return null;
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, ...(square ? { allowsEditing: true, aspect: [1, 1] } : {}) };
  const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return res.canceled ? null : (res.assets[0] ?? null);
}

/** "Take photo" or "Choose from library". */
export function choosePhotoSource(onPick: (s: PhotoSource) => void) {
  const options = ["Take Photo", "Choose from Library", "Cancel"];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, (i) => (i === 0 ? onPick("camera") : i === 1 ? onPick("library") : null));
  } else {
    Alert.alert("Add a photo", undefined, [
      { text: "Take Photo", onPress: () => onPick("camera") },
      { text: "Choose from Library", onPress: () => onPick("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  }
}
