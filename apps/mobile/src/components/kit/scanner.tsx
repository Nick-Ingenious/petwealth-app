import { useRef } from "react";
import { Linking, Modal, Pressable, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { Button, T } from "@/components/ui";
import { colors } from "@/lib/theme";

/**
 * Full-screen camera scanner; calls onResult with the first QR value it sees. The camera is only
 * mounted while this is open (one camera preview at a time).
 */
export function Scanner({ visible, onResult, onClose }: { visible: boolean; onResult: (value: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // The scanner reports the same code many times a second; take the first one only.
  const done = useRef(false);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} onShow={() => {
        done.current = false;
        if (permission && !permission.granted && permission.canAskAgain) requestPermission();
      }} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: "#000000" }} accessibilityLabel="Scan kit QR code">
        {!permission ? null : permission.granted ? (
          <>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => {
                if (done.current || !data) return;
                done.current = true;
                onResult(data);
              }}
            />
            <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 256, height: 256, borderRadius: 24, borderWidth: 4, borderColor: "rgba(255,255,255,0.8)" }} />
            </View>
            <T size={17} color="#FFFFFF" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 40, textAlign: "center" }}>
              Point at the QR code on the tube label
            </T>
          </>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 20 }}>
            <T size={17} color="#FFFFFF" style={{ textAlign: "center" }}>
              {permission.canAskAgain
                ? "Allow camera access to scan the QR code on your tube."
                : "We couldn't open the camera. Type the kit ID printed under the QR code instead, or allow camera access in Settings."}
            </T>
            {permission.canAskAgain ? (
              <Button title="Allow camera" variant="white" onPress={requestPermission} style={{ alignSelf: "stretch" }} />
            ) : (
              <Button title="Open Settings" variant="white" onPress={() => Linking.openSettings()} style={{ alignSelf: "stretch" }} />
            )}
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close scanner"
          onPress={onClose}
          style={{ position: "absolute", top: insets.top + 12, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center" }}
        >
          <X size={24} color={colors.ink} />
        </Pressable>
      </View>
    </Modal>
  );
}
