import { File, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { absoluteUrl } from "@/lib/api";

/** Downloads a portal file (FedEx code, label PDF) as the signed-in customer into the app cache. */
export async function downloadAuthed(path: string, fileName: string, headers: Record<string, string>): Promise<File> {
  const destination = new File(Paths.cache, fileName);
  return File.downloadFileAsync(absoluteUrl(path), destination, { headers, idempotent: true });
}

/** Saves an image to the customer's photo library. Returns false when they don't allow it. */
export async function saveImageToPhotos(file: File): Promise<boolean> {
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) return false;
  await MediaLibrary.Asset.create(file.uri);
  return true;
}

/** Opens the share sheet (Print, Save to Files, Mail) for a downloaded file. */
export async function shareFile(file: File, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device.");
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle, UTI: mimeType === "application/pdf" ? "com.adobe.pdf" : undefined });
}
