/**
 * Native versions of the report sections in packages/lab-report/src/report-view.tsx.
 * Same copy, colors and order as the web report, so customers see one report everywhere.
 */
import { useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowRight, CalendarCheck, Check, ChevronRight, CircleAlert, TriangleAlert } from "lucide-react-native";
import type { LabReport } from "@/lib/api";
import { Display, KitImage, T } from "@/components/ui";
import { colors } from "@/lib/theme";
import { CAN_PRESCRIBE, EMERGENCY_SIGNS, PAWP_URL, SIGNS_TO_WATCH, SPECIMEN, STORE_URL, firstSentence, nextTest, truncName } from "./copy";

export type Pathogen = LabReport["detected"][number];

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
export const fmt = (d: string | null) => (d ? shortDate.format(new Date(d)) : null);

/** Lab Cq, or 40.0 ("none") when nothing amplified. */
const ctText = (cq: number | null) => (cq ?? 40).toFixed(1);

const VET_LABEL = {
  routine: "Mention it at your next regular vet visit",
  soon: "Book a vet visit in the next week or two",
  promptly: "Contact your vet promptly",
} as const;

export const openVet = () => Linking.openURL(PAWP_URL);

export function Eyebrow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <T weight="bold" size={12} color="#5F666B" style={{ textTransform: "uppercase", letterSpacing: 0.72 }}>
        {children}
      </T>
    </View>
  );
}

/** A rounded pill link out to the Pawp tele-vet. */
export function VetButton({ title, bg = colors.lilac, fg = colors.ink, style }: { title: string; bg?: string; fg?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={openVet}
      style={({ pressed }) => [s.vetButton, { backgroundColor: bg, opacity: pressed ? 0.85 : 1 }, style]}
    >
      <T weight="semibold" size={14} color={fg} style={{ flexShrink: 1, textAlign: "center" }}>
        {title}
      </T>
      <ArrowRight size={16} color={fg} />
    </Pressable>
  );
}

// ── Pathogen card ────────────────────────────────────────────────────────

function CtTile({ cq }: { cq: number | null }) {
  return (
    <View style={{ borderRadius: 16, backgroundColor: "#F9F8F5", padding: 16 }}>
      <Eyebrow>CT value</Eyebrow>
      <Display size={24} color="#020617" style={{ marginTop: 4 }}>
        {String(Number((cq ?? 40).toFixed(1)))}
      </Display>
      <T size={12} color={colors.body} style={{ marginTop: 8 }}>
        15 = high · 40 = none
      </T>
    </View>
  );
}

function Labeled({ label, text }: { label: string; text: string }) {
  return (
    <View>
      <Eyebrow>{label}</Eyebrow>
      <T size={14} color="#1E2228" style={{ marginTop: 4, lineHeight: 20 }}>
        {text}
      </T>
    </View>
  );
}

export function PathogenCard({ p, petName, defaultOpen, meaning = null }: { p: Pathogen; petName: string | null; defaultOpen: boolean; meaning?: string | null }) {
  const [open, setOpen] = useState(defaultOpen);
  const detected = p.detected;
  const summary = firstSentence(p.whatIsIt);
  const pet = petName ? truncName(petName) : "your pet";
  return (
    <View style={s.pathogen}>
      <LinearGradient colors={[detected ? "#FFF4E7" : "#F3FFF1", "#FFFFFF"]} locations={[0, 1]} style={s.pathogenTint} pointerEvents="none" />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          <Image source={detected ? require("../../../assets/report/virus.png") : require("../../../assets/report/virus-green.png")} style={{ width: 22, height: 22, marginTop: 2 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T weight="semibold" size={16} style={{ lineHeight: 21 }}>
              {p.name}
            </T>
            {open && p.commonName ? (
              <T size={14} color="#6A7282" style={{ fontStyle: "italic" }}>
                {p.commonName}
              </T>
            ) : null}
            {p.tagName ? (
              <T size={14} color="#4B5563" style={{ fontStyle: "italic" }}>
                {p.tagName}
              </T>
            ) : null}
          </View>
          <ChevronRight size={20} color={colors.faint} style={{ marginTop: 2, transform: [{ rotate: open ? "90deg" : "0deg" }] }} />
        </View>
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          {detected ? (
            <T size={16}>
              CT Value:{" "}
              <T weight="bold" size={20} color="#FF6900">
                {ctText(p.cq)}
              </T>
            </T>
          ) : (
            <T size={12} color="#6A7282">
              CT Value: {ctText(p.cq)} · not detected
            </T>
          )}
          {detected ? (
            <View style={[s.chip, { backgroundColor: "#FF6900" }]}>
              <T weight="bold" size={12} color="#FFFFFF">
                Detected
              </T>
            </View>
          ) : (
            <View style={[s.chip, { backgroundColor: "#ECFDF5" }]}>
              <T weight="semibold" size={12} color="#059669">
                Not detected
              </T>
            </View>
          )}
        </View>
        {summary ? (
          <T size={14} color={colors.body} style={{ marginTop: 8, lineHeight: 20 }}>
            {summary}
          </T>
        ) : null}
      </Pressable>

      {open ? (
        <View style={{ marginTop: 20, gap: 20 }}>
          {!detected ? (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: "#34D399", backgroundColor: "#ECFDF5", paddingHorizontal: 12, paddingVertical: 10 }}>
              <T size={14} color={colors.success}>
                ✓{"  "}
                {p.name} was not detected in {pet}&apos;s sample. This is a positive indicator for health.
              </T>
            </View>
          ) : (
            <CtTile cq={p.cq} />
          )}
          {meaning ? (
            <View style={{ borderRadius: 12, backgroundColor: "#F4F0FF", padding: 12 }}>
              <Labeled label={`What this means for ${pet}`} text={meaning} />
            </View>
          ) : null}
          {p.whatIsIt ? <Labeled label="What is it" text={p.whatIsIt} /> : null}
          {p.whyItMatters ? <Labeled label="Why it matters" text={p.whyItMatters} /> : null}
          {p.impact ? (
            <T size={14} color="#1E2228" style={{ lineHeight: 20 }}>
              <T weight="bold" size={14} color="#191B1D" style={{ fontStyle: "italic" }}>
                Impact:
              </T>{" "}
              {p.impact}
            </T>
          ) : null}
          {detected ? <VetButton title={`Ask a vet about ${p.commonName ?? p.name}`} /> : null}
        </View>
      ) : null}
    </View>
  );
}

// ── Sections ─────────────────────────────────────────────────────────────

export function AskAVet({ petName }: { petName: string | null }) {
  return (
    <LinearGradient colors={["#EAC8F4", "#EAC8F4", "#DEDCFC"]} locations={[0, 0.649, 0.99]} style={{ borderRadius: 25, padding: 20, alignItems: "center" }}>
      <Image source={require("../../../assets/report/pawp-phone.png")} style={{ width: "100%", maxWidth: 288, aspectRatio: 599 / 399 }} contentFit="contain" />
      <Display size={24} color="#351C6F" style={{ marginTop: 12, textAlign: "center" }}>
        Looking for personalized guidance with {petName ? truncName(petName) : "your pet"}’s results?
      </Display>
      <T size={14} color="#4B5563" style={{ marginTop: 8, textAlign: "center" }}>
        Schedule a call with our licensed 24/7 tele-vet via Pawp.
      </T>
      <VetButton title="Ask a Vet Anything" bg="#FFFFFF" style={{ marginTop: 16, alignSelf: "stretch" }} />
    </LinearGradient>
  );
}

export function InfoCard({ icon, title, children, style }: { icon: ReactNode; title: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: 12, padding: 16, flexDirection: "row", alignItems: "flex-start", gap: 12 }, style]}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.stone, alignItems: "center", justifyContent: "center" }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <T weight="medium" size={16} color="#1F2937">
          {title}
        </T>
        <T size={14} color="#4B5563" style={{ marginTop: 4, lineHeight: 20 }}>
          {children}
        </T>
      </View>
    </View>
  );
}

export function NextTestCard({ base }: { base: string }) {
  const { months, label } = nextTest(new Date(base));
  return (
    <View style={[s.whiteCard, { alignItems: "center" }]}>
      <CalendarCheck size={24} color={colors.ink} />
      <Eyebrow style={{ marginTop: 8 }}>Next recommended test</Eyebrow>
      <Display size={24} color="#020617" style={{ marginTop: 4 }}>
        {months} month{months === 1 ? "" : "s"}
      </Display>
      <T size={12} color="#4B5563" style={{ marginTop: 4 }}>
        Retest in {label}
      </T>
    </View>
  );
}

export function EmergencySigns({ panel }: { panel: LabReport["panel"] }) {
  return (
    <View style={s.whiteCard}>
      <Eyebrow>Emergency signs to watch for</Eyebrow>
      <View style={{ marginTop: 12, gap: 12 }}>
        {EMERGENCY_SIGNS[panel].map((sign) => (
          <View key={sign} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            <CircleAlert size={16} color="#B0791F" style={{ marginTop: 2 }} />
            <T size={14} color="#1E2228" style={{ flex: 1 }}>
              {sign}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

export function KitJourney({ report }: { report: LabReport }) {
  const j = report.journey;
  const steps: { title: string; detail?: string; meta: string | null }[] = [
    { title: "Activated Kit", detail: "Your kit is registered!", meta: `Kit ID: ${report.kitCode}` },
    { title: "Sample collected", meta: [fmt(j.collectedAt), SPECIMEN[report.panel]].filter(Boolean).join(" · ") },
    { title: "Your shipping QR code is ready", meta: "FedEx has your mailer" },
    { title: "In Transit", meta: fmt(j.inTransitAt) },
    { title: "Received at Lab", meta: j.receivedAt ? `${fmt(j.receivedAt)} · Petwealth Diagnostics, Addison TX` : null },
    { title: "Results ready", meta: fmt(report.releasedAt) },
  ];
  return (
    <View style={s.whiteCard}>
      <Eyebrow>Kit journey</Eyebrow>
      <View style={{ marginTop: 16 }}>
        {steps.map((st, i) => (
          <View key={st.title} style={{ flexDirection: "row", gap: 12, paddingBottom: i < steps.length - 1 ? 20 : 0 }}>
            {i < steps.length - 1 ? <View style={s.journeyLine} /> : null}
            <View style={s.journeyDot}>
              <Check size={14} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T weight="semibold" size={st.detail ? 12 : 14} color={st.detail ? colors.muted : colors.ink}>
                {st.title}
              </T>
              {st.detail ? (
                <T weight="semibold" size={18}>
                  {st.detail}
                </T>
              ) : null}
              {st.meta ? (
                <T size={12} color={colors.muted}>
                  {st.meta}
                </T>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function KitLinkRow({ report, title, onPress }: { report: LabReport; title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [s.kitLink, { opacity: pressed ? 0.85 : 1 }]}>
      <KitImage species={report.species} panel={report.panel} style={{ width: 88, height: 48 }} />
      <T weight="semibold" size={16} style={{ flex: 1 }}>
        {title}
      </T>
      <ChevronRight size={20} color={colors.faint} />
    </Pressable>
  );
}

export function KitLinks({ report }: { report: LabReport }) {
  return (
    <View style={{ gap: 12 }}>
      <KitLinkRow report={report} title="Purchase another kit" onPress={() => Linking.openURL(STORE_URL)} />
      <KitLinkRow report={report} title="Activate another kit" onPress={() => router.push("/register")} />
    </View>
  );
}

export function CareTab({ report }: { report: LabReport }) {
  const pet = report.pet.name;
  const clean = report.status === "clean";
  const tiles = [
    { title: pet ? `${truncName(pet)}'s results pre-loaded` : "Results pre-loaded", body: "CT values loaded before appointment." },
    { title: "Specialist matched", body: "Routed to vets with experience." },
    { title: "Available right now", body: "No waiting room. Connect in minutes." },
    { title: "Can prescribe*", body: CAN_PRESCRIBE[report.panel] },
  ];
  const ai = report.aiSummary;
  const steps = ai?.nextSteps.map((x) => x.trim()).filter(Boolean) ?? [];
  return (
    <View style={{ gap: 16 }}>
      {ai && steps.length ? (
        <View style={s.whiteCard}>
          <Display size={24} color="#1F2937">
            Your next steps
          </Display>
          <View style={{ marginTop: 12, gap: 12 }}>
            {steps.map((step, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#F2ECFF", alignItems: "center", justifyContent: "center" }}>
                  <T weight="bold" size={12} color={colors.violet}>
                    {i + 1}
                  </T>
                </View>
                <T size={14} color="#1E2228" style={{ flex: 1, lineHeight: 20 }}>
                  {step}
                </T>
              </View>
            ))}
          </View>
          <View style={{ marginTop: 16, borderRadius: 12, backgroundColor: "#F9F8F5", paddingHorizontal: 16, paddingVertical: 12 }}>
            <T size={14} color="#1E2228">
              <T weight="bold" size={14} color="#1E2228">
                {VET_LABEL[ai.vetUrgency]}.
              </T>{" "}
              {ai.vetReason}
            </T>
          </View>
        </View>
      ) : null}
      <AskAVet petName={pet} />
      <View style={{ borderRadius: 16, borderWidth: 2, borderColor: "#EAE0FF", backgroundColor: "#F4F0FF", padding: 20 }}>
        <Display size={24} color="#5B21B6">
          Get a personalized plan from a licensed vet
        </Display>
        <T size={14} color="#5B21B6" style={{ marginTop: 4 }}>
          Powered by Pawp. Licensed vets available 24/7.
        </T>
        <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map((t) => (
            <View key={t.title} style={{ width: "48.5%", borderRadius: 12, backgroundColor: "rgba(255,255,255,0.65)", padding: 12 }}>
              <T weight="semibold" size={14} color="#5B21B6">
                {t.title}
              </T>
              <T size={12} color="#5B21B6" style={{ marginTop: 2 }}>
                {t.body}
              </T>
            </View>
          ))}
        </View>
        <VetButton title="Ask a Vet Anything" style={{ marginTop: 16 }} />
        <T size={12} color="#846ABF" style={{ marginTop: 8, textAlign: "center" }}>
          Licensed vets · Available 24/7 · Powered by Pawp
        </T>
      </View>
      <View style={s.whiteCard}>
        <Display size={24} color="#1F2937">
          Signs to Watch for
        </Display>
        <T size={14} color="#4B5563" style={{ marginTop: 4 }}>
          {clean
            ? `${pet ?? "Your pet"} doesn't need intervention right now. Focus on prevention to keep their results clear.`
            : `Emergency Signs to tell the vet if ${pet ?? "your pet"} has:`}
        </T>
        <View style={{ marginTop: 16, gap: 16 }}>
          {SIGNS_TO_WATCH[report.panel].map((sg) => (
            <View key={sg.title} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center" }}>
                <TriangleAlert size={16} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <T weight="semibold" size={14}>
                  {sg.title}
                </T>
                <T size={14} color="#4B5563">
                  {sg.body}
                </T>
              </View>
            </View>
          ))}
        </View>
      </View>
      <NextTestCard base={report.journey.collectedAt ?? report.releasedAt} />
      <EmergencySigns panel={report.panel} />
    </View>
  );
}

const s = StyleSheet.create({
  vetButton: { minHeight: 44, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  pathogen: { overflow: "hidden", borderRadius: 18, borderWidth: 1, borderColor: "rgba(0,0,0,0.06)", backgroundColor: "#FFFFFF", padding: 16 },
  pathogenTint: { position: "absolute", top: 0, left: 0, right: 0, height: 64 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  whiteCard: { borderRadius: 18, backgroundColor: "#FFFFFF", padding: 20 },
  journeyLine: { position: "absolute", left: 11, top: 24, bottom: 0, width: 2, backgroundColor: "rgba(47,107,79,0.3)" },
  journeyDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: "#2F6B4F", alignItems: "center", justifyContent: "center" },
  kitLink: { minHeight: 80, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: colors.stone, paddingHorizontal: 16, paddingVertical: 12 },
});
