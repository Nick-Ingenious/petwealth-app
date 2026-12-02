import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { ArrowRight, BookOpen, Check, Lightbulb, Lock } from "lucide-react-native";
import { T } from "@/components/ui";
import { colors } from "@/lib/theme";

export type StepState = "done" | "current" | "todo";

const LIME = "#65A30D";
const LIME_TEXT = "#4D7C0F";
const AMBER = "#F59E0B";
const AMBER_TEXT = "#D97706";

/** A later step that can't start yet, so its controls (like the FedEx code) don't pull attention ahead of the current one. */
export function Locked({ children }: { children: ReactNode }) {
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: colors.paper, paddingHorizontal: 14, paddingVertical: 6 }}>
      <Lock size={16} color={colors.zinc500} />
      <T size={16} color={colors.zinc500}>
        {children}
      </T>
    </View>
  );
}

/** One step on the kit timeline: a dot and a line on the left, title and content on the right. */
export function Step({ n, title, state, last, children }: { n?: number; title: string; state: StepState; last?: boolean; children: ReactNode }) {
  const tone = state === "done" ? LIME : state === "current" ? AMBER : colors.zinc200;
  const text = state === "done" ? LIME_TEXT : state === "current" ? AMBER_TEXT : "#A1A1AA";
  return (
    <View style={{ paddingLeft: 48, paddingBottom: last ? 0 : 40 }}>
      {!last ? <View style={{ position: "absolute", left: 15, top: 32, bottom: 0, width: 4, borderRadius: 2, backgroundColor: state === "done" ? "rgba(101,163,13,0.7)" : tone }} /> : null}
      <View
        style={{ position: "absolute", left: 0, top: 0, width: 36, height: 36, borderRadius: 18, borderWidth: 4, borderColor: tone, backgroundColor: state === "done" ? LIME : colors.paper, alignItems: "center", justifyContent: "center" }}
      >
        {state === "done" ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : null}
      </View>
      <T weight="semibold" size={17} color={text} style={{ textTransform: "uppercase", letterSpacing: 0.6, marginTop: 5 }} accessibilityRole="header">
        {n ? `Step ${n}: ` : ""}
        {title}
      </T>
      <View style={{ marginTop: 8 }}>{children}</View>
    </View>
  );
}

/** Page range in the printed booklet that ships in every kit (same pagination in all three). */
export function BookletRef({ pages }: { pages: string }) {
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: colors.zinc100, paddingHorizontal: 12, paddingVertical: 4 }}>
      <BookOpen size={14} color={colors.zinc500} />
      <T weight="medium" size={14} color={colors.zinc500}>
        Booklet {pages}
      </T>
    </View>
  );
}

/** Yellow tip box with a lightbulb. */
export function Tip({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, borderRadius: 24, backgroundColor: colors.sun50, padding: 18 }}>
      <Lightbulb size={22} color={colors.amber} style={{ marginTop: 3 }} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/** The "Next step" box at the end of a step: a prompt, one clear button forward, and what comes after. */
export function NextStep({ prompt, label, onPress, busy, footnote, error }: { prompt: string; label: string; onPress: () => void; busy?: boolean; footnote: string; error?: string | null }) {
  return (
    <View style={{ borderRadius: 24, backgroundColor: colors.lilac100, padding: 16 }}>
      <T weight="bold" size={12} color="#6D28D9" style={{ textTransform: "uppercase", letterSpacing: 1.4 }}>
        Next step
      </T>
      <T size={17} style={{ marginTop: 6 }}>
        {prompt}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={onPress}
        style={({ pressed }) => ({ marginTop: 16, minHeight: 56, borderRadius: 999, backgroundColor: colors.ink, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 12, opacity: busy ? 0.75 : pressed ? 0.85 : 1 })}
      >
        <T weight="semibold" size={16} color="#FFFFFF" style={{ flexShrink: 1, textAlign: "center" }}>
          {busy ? "Saving…" : label}
        </T>
        {!busy ? (
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.lilac300, alignItems: "center", justifyContent: "center" }}>
            <ArrowRight size={16} color={colors.ink} />
          </View>
        ) : null}
      </Pressable>
      {error ? (
        <T size={14} color={colors.danger} style={{ marginTop: 8 }} accessibilityRole="alert">
          {error}
        </T>
      ) : null}
      <T size={14} color={colors.zinc600} style={{ marginTop: 10, textAlign: "center" }}>
        {footnote}
      </T>
    </View>
  );
}
