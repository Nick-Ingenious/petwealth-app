import { useState, type ReactNode } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { File } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FileText, Paperclip, X } from "lucide-react-native";
import { PET_DOCUMENT_MAX_BYTES, petDocumentSchema, petRecordFileName } from "@petwealth/domain";
import { AuthedImage, T } from "@/components/ui";
import { downloadAuthed, shareFile } from "@/components/kit/files";
import { useApi } from "@/lib/api";
import { pickPhoto, resizePhoto, type PhotoSource } from "@/lib/photo";
import { colors } from "@/lib/theme";

/** A chosen file, held in the form and saved with it. */
export interface ChosenDocument {
  name: string;
  dataUrl: string;
}

/** Sharp enough to read a certificate's small print. */
const PAGE_SIDE = 1800;
const ERROR = "#B4440F";
const TOO_BIG = "That file is over 3 MB. Try a smaller one, or take a photo of it.";

type Source = PhotoSource | "file";

/** "Take Photo", "Choose from Library" or "Choose a PDF". */
function chooseSource(onPick: (s: Source) => void) {
  const choices: { label: string; source: Source }[] = [
    { label: "Take Photo", source: "camera" },
    { label: "Choose from Library", source: "library" },
    { label: "Choose a PDF", source: "file" },
  ];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions({ options: [...choices.map((c) => c.label), "Cancel"], cancelButtonIndex: choices.length }, (i) => choices[i] && onPick(choices[i].source));
  } else {
    // Android alerts hold three buttons, so tapping outside is how to cancel.
    Alert.alert("Add a file", undefined, choices.map((c) => ({ text: c.label, onPress: () => onPick(c.source) })), { cancelable: true });
  }
}

/** Choose one PDF or photo. Photos are made smaller here; PDFs are sent as they are. */
export function DocumentField({ value, onChange, label }: { value: ChosenDocument | null; onChange: (doc: ChosenDocument | null) => void; label: string }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (source: Source) => {
    setError(null);
    try {
      let chosen: ChosenDocument;
      if (source === "file") {
        const res = await File.pickFileAsync({ mimeTypes: ["application/pdf"] });
        if (res.canceled) return;
        setWorking(true);
        if (res.result.size > PET_DOCUMENT_MAX_BYTES) return setError(TOO_BIG);
        chosen = { name: res.result.name, dataUrl: `data:application/pdf;base64,${await res.result.base64()}` };
      } else {
        const asset = await pickPhoto(source, { why: "add a photo of your paperwork" });
        if (!asset) return;
        setWorking(true);
        chosen = { name: "Photo added", dataUrl: await resizePhoto(asset, PAGE_SIDE, 0.8) };
      }
      const checked = petDocumentSchema.safeParse(chosen.dataUrl);
      if (checked.success) onChange(chosen);
      else setError(checked.error.issues[0]!.message);
    } catch {
      setError("We could not read that file. Try another one.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <View>
      {value ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", paddingVertical: 8, paddingLeft: 16, paddingRight: 8 }}>
          <FileText size={20} color={colors.body} />
          <T weight="semibold" size={14.5} numberOfLines={1} style={{ flex: 1 }}>
            {value.name}
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove file" onPress={() => onChange(null)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <X size={20} color={colors.body} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: working }}
          disabled={working}
          onPress={() => chooseSource(choose)}
          style={{ minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 20, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.3)" }}
        >
          {working ? <ActivityIndicator size="small" color={colors.ink} /> : <Paperclip size={20} color={colors.ink} />}
          <T weight="semibold" size={14.5}>
            {working ? "Adding file" : label}
          </T>
        </Pressable>
      )}
      {error ? (
        <T size={14} color={ERROR} accessibilityRole="alert" style={{ marginTop: 8 }}>
          {error}
        </T>
      ) : value ? null : (
        <T size={13.5} color={colors.body} style={{ marginTop: 6 }}>
          A PDF or photo, up to 3 MB. Only you can open it.
        </T>
      )}
    </View>
  );
}

/** Opens a saved file: a photo full screen, a PDF in the share sheet (view, print or save it). */
export function OpenDocument({ doc, style, children }: { doc: { url: string; mimeType: string; title: string }; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const api = useApi();
  const insets = useSafeAreaInsets();
  const [viewing, setViewing] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = async () => {
    if (doc.mimeType.startsWith("image/")) return setViewing(true);
    setBusy(true);
    try {
      const file = await downloadAuthed(doc.url, petRecordFileName(doc.title, doc.mimeType), await api.authHeaders());
      await shareFile(file, doc.mimeType, doc.title);
    } catch {
      Alert.alert("Couldn't open the file", "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${doc.title}`} accessibilityState={{ busy }} disabled={busy} onPress={open} style={[style, busy ? { opacity: 0.5 } : null]}>
        {children}
      </Pressable>
      <Modal visible={viewing} animationType="fade" onRequestClose={() => setViewing(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: "#19242B" }}>
          <AuthedImage path={doc.url} contentFit="contain" accessibilityLabel={doc.title} style={StyleSheet.absoluteFill} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => setViewing(false)}
            style={{ position: "absolute", top: insets.top + 8, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(25,36,43,0.7)", alignItems: "center", justifyContent: "center" }}
          >
            <X size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}
