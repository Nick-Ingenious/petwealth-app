import { useState } from "react";
import { Alert, Linking, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Printer, TriangleAlert, X } from "lucide-react-native";
import { DROP_OFF_WITHIN_DAYS } from "@petwealth/domain";
import { AuthedImage, Button, T } from "@/components/ui";
import { errorMessage, keys, useApi, type Kit } from "@/lib/api";
import { colors } from "@/lib/theme";
import { downloadAuthed, saveImageToPhotos, shareFile } from "./files";
import { PickupBooked, SchedulePickup } from "./pickup";
import { Tip } from "./steps";

export const SUPPORT_EMAIL = "support@petwealth.com";

type Mailer = NonNullable<Kit["mailer"]>;

/** Step 4 once it can start: the FedEx code (or why it isn't ready yet). */
export function ShipDetails({ kit, shipped }: { kit: Kit; shipped: boolean }) {
  const mailer = kit.mailer;
  if (mailer?.status === "failed") {
    const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`FedEx code for kit ${kit.code}`)}`;
    return (
      <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: colors.dangerLine, backgroundColor: colors.dangerBg, padding: 18 }}>
        <TriangleAlert size={22} color="#DC2626" style={{ marginTop: 3 }} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" size={17} color={colors.zinc800}>
            We couldn&apos;t create your FedEx code
          </T>
          <T size={17} color={colors.zinc700} style={{ marginTop: 4 }}>
            Something went wrong on our side. Email{" "}
            <T weight="semibold" size={17} color={colors.zinc800} style={{ textDecorationLine: "underline" }} onPress={() => Linking.openURL(mail)} accessibilityRole="link">
              {SUPPORT_EMAIL}
            </T>{" "}
            with your kit ID ({kit.code}) and we&apos;ll get it sorted. Keep your sealed mailer until then.
          </T>
        </View>
      </View>
    );
  }
  if (!mailer || mailer.status === "pending") {
    return (
      <T size={17} color={colors.zinc600}>
        We&apos;re preparing your FedEx code. It will appear here shortly.
      </T>
    );
  }
  if (shipped) {
    return (
      <T size={17} color={colors.zinc500}>
        On its way to the lab with FedEx · {mailer.rmaNumber}
      </T>
    );
  }
  return <LabelReady kit={kit} mailer={mailer} />;
}

function LabelReady({ kit, mailer }: { kit: Kit; mailer: Mailer }) {
  const pdf = mailer.labelFormat === "pdf";
  const labelPath = `/api/mailers/${mailer.id}/label`;
  const [zoom, setZoom] = useState(false);
  if (kit.pickups && mailer.pickup) {
    // A FedEx driver is coming: the booking, then the label to print and attach.
    return (
      <View style={{ gap: 16 }}>
        <PickupBooked code={kit.code} mailerId={mailer.id} pickup={mailer.pickup} />
        <PdfButtons mailer={mailer} />
      </View>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      {kit.pickups ? <SchedulePickup code={kit.code} mailerId={mailer.id} hasQrCode={mailer.labelFormat === "qr_png"} /> : null}
      <T weight="semibold" size={23}>
        {pdf ? "Your return shipping label is ready!" : "Your shipping label is ready"}
      </T>
      <T size={17} color={colors.zinc600}>
        {pdf
          ? "Print your prepaid return shipping label, securely attach it to your sealed mailer, and drop it off at a FedEx location."
          : "Take your sealed mailer to any FedEx counter. Show them this code and they'll print the label and stick it on for you, so you don't need a printer."}
      </T>
      {mailer.labelFormat === "qr_png" ? (
        <View style={{ borderRadius: 24, borderWidth: 2, borderStyle: "dashed", borderColor: colors.lilac300, backgroundColor: colors.paper, padding: 24, alignItems: "center" }}>
          <AuthedImage path={labelPath} style={{ width: "100%", maxWidth: 256, aspectRatio: 1 }} contentFit="contain" accessibilityLabel={`FedEx return QR code ${mailer.rmaNumber ?? ""}`} />
          <T size={14} color={colors.zinc600} style={{ marginTop: 8 }}>
            RMA Number: {mailer.rmaNumber}
          </T>
        </View>
      ) : null}
      {pdf ? <PdfButtons mailer={mailer} /> : <Button title="Show code at the counter" variant="lilac" onPress={() => setZoom(true)} />}
      {!pdf ? <SaveLabelButton mailer={mailer} /> : null}
      {mailer.labelFormat === "qr_png" && kit.printableLabels ? <PrintableLabelButton code={kit.code} mailerId={mailer.id} /> : null}
      <Tip>
        {pdf ? (
          <>
            <T weight="semibold" size={17} color={colors.zinc800}>
              Helpful tip
            </T>
            <T size={17} color={colors.zinc700} style={{ marginTop: 4 }}>
              For optimal sample quality, ship your sample within {DROP_OFF_WITHIN_DAYS} days of collection. Once your printed label is attached, you can drop off your
              package at an eligible FedEx location or drop box.
            </T>
          </>
        ) : (
          <T size={17} color={colors.zinc700}>
            Drop off your sample within {DROP_OFF_WITHIN_DAYS} days of collection. If using a QR code, visit a staffed FedEx location that supports QR code scanning. FedEx
            drop boxes cannot print shipping labels.
          </T>
        )}
      </Tip>
      {mailer.labelFormat === "qr_png" ? <CounterCode visible={zoom} onClose={() => setZoom(false)} path={labelPath} rmaNumber={mailer.rmaNumber} /> : null}
    </View>
  );
}

/** Full-screen QR for the FedEx counter: big and on white, so the scanner reads it first time. */
function CounterCode({ visible, onClose, path, rmaNumber }: { visible: boolean; onClose: () => void; path: string; rmaNumber: string | null }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: "#FFFFFF", paddingTop: insets.top, paddingBottom: insets.bottom, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close code" onPress={onClose} hitSlop={12} style={{ position: "absolute", top: insets.top + 12, right: 16, width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <X size={28} color={colors.ink} />
        </Pressable>
        <AuthedImage path={path} style={{ width: "100%", aspectRatio: 1 }} contentFit="contain" accessibilityLabel={`FedEx return QR code ${rmaNumber ?? ""}`} />
        <T weight="semibold" size={18} style={{ marginTop: 16 }}>
          RMA Number: {rmaNumber}
        </T>
      </View>
    </Modal>
  );
}

/** PDF labels: open the share sheet, which offers Print and Save to Files. */
function PdfButtons({ mailer }: { mailer: Mailer }) {
  const api = useApi();
  const [busy, setBusy] = useState<"print" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = async (which: "print" | "save") => {
    setError(null);
    setBusy(which);
    try {
      const file = await downloadAuthed(`/api/mailers/${mailer.id}/label?download=1`, `Petwealth-FedEx-${mailer.rmaNumber ?? "label"}.pdf`, await api.authHeaders());
      await shareFile(file, "application/pdf", which === "print" ? "Print Shipping Label" : "Download Shipping Label");
    } catch {
      setError("We couldn't open the label. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <Button title="Print Shipping Label" variant="lilac" loading={busy === "print"} disabled={busy !== null} onPress={() => open("print")} />
      <Button title="Download Shipping Label" variant="outline" loading={busy === "save"} disabled={busy !== null} onPress={() => open("save")} />
      {error ? (
        <T size={14} color={colors.danger} style={{ textAlign: "center" }} accessibilityRole="alert">
          {error}
        </T>
      ) : null}
    </View>
  );
}

/** Saves the branded FedEx code card (what it's for, which kits) to Photos. */
function SaveLabelButton({ mailer }: { mailer: Mailer }) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const save = async () => {
    setMessage(null);
    setBusy(true);
    try {
      const file = await downloadAuthed(`/api/mailers/${mailer.id}/label?card=1`, `Petwealth-FedEx-${mailer.rmaNumber ?? "code"}.png`, await api.authHeaders());
      const saved = await saveImageToPhotos(file);
      setMessage(saved ? { text: "Saved to Photos.", ok: true } : { text: "Allow Petwealth to add to Photos in Settings, or take a screenshot of the code instead.", ok: false });
    } catch {
      setMessage({ text: "We couldn't save the code. Take a screenshot of it instead.", ok: false });
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <Button title="Save to Photos" variant="outline" loading={busy} onPress={save} />
      {message ? (
        <T size={14} color={message.ok ? colors.success : colors.danger} style={{ marginTop: 8, textAlign: "center" }} accessibilityRole={message.ok ? undefined : "alert"}>
          {message.text}
        </T>
      ) : null}
    </View>
  );
}

/**
 * Some drop-off points (often third-party ones in rural areas) can't scan a QR code. This swaps
 * the code for a printable FedEx label; the screen then shows the label to print instead.
 */
function PrintableLabelButton({ code, mailerId }: { code: string; mailerId: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const swap = useMutation({
    mutationFn: () => api.post(`mailers/${mailerId}/printed-label`),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.kit(code) }), qc.invalidateQueries({ queryKey: keys.home })]),
  });
  const confirm = () =>
    Alert.alert("Switch to a printable shipping label?", "You'll need a printer, and your QR code will no longer be valid.", [
      { text: "Cancel", style: "cancel" },
      { text: "Switch", onPress: () => swap.mutate() },
    ]);
  return (
    <View style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: colors.paper, padding: 18 }}>
      <T weight="semibold" size={17}>
        Prefer to print your shipping label?
      </T>
      <T size={16} color={colors.zinc600} style={{ marginTop: 4 }}>
        If your FedEx location cannot scan QR codes, you can print your prepaid shipping label at home and attach it directly to your protective bubble mailer. A separate
        FedEx envelope is not required.
      </T>
      <T size={16} color={colors.zinc600} style={{ marginTop: 8 }}>
        <T weight="semibold" size={16} color={colors.zinc800}>
          Please note:
        </T>{" "}
        Your QR code will no longer be valid once you switch to a printable label.
      </T>
      <Button
        title={swap.isPending ? "Creating label…" : "Get a printable shipping label"}
        variant="outline"
        size="md"
        loading={swap.isPending}
        onPress={confirm}
        icon={<Printer size={18} color={colors.ink} />}
        style={{ marginTop: 16, minHeight: 48 }}
      />
      {swap.error ? (
        <T size={14} color={colors.danger} style={{ marginTop: 8 }} accessibilityRole="alert">
          {errorMessage(swap.error)}
        </T>
      ) : null}
    </View>
  );
}
