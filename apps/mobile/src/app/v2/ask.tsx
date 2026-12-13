import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowUp, HeartPulse } from "lucide-react-native";
import { T } from "@/components/ui";
import { ASK_SUGGESTIONS, petById } from "@/components/v2/data";
import { Avatar, Display, Eyebrow, MockGate, MockNote, Page, TAB_CLEARANCE, softShadow, v2 } from "@/components/v2/ui";
import { fonts } from "@/lib/theme";

/** Sample thread for review. Calm, non-diagnostic, points to the vet. */
const THREAD = [
  { from: "you", text: "What should I ask her vet about these results?" },
  {
    from: "team",
    text: "Good question to bring along. Show them Mochi's oral result and ask whether her gumline looks inflamed, whether a dental exam or cleaning makes sense now, and what to watch for at home. Your vet can confirm what's happening below the gumline.",
  },
  { from: "you", text: "Thanks. Should I start brushing before the appointment?" },
  { from: "team", text: "Yes, gentle daily brushing with a pet toothpaste is a good habit either way. Start slow, a few teeth at a time. We'll track her streak on the Plan tab." },
] as const;

export default function V2Ask() {
  const pet = petById("kaia");
  const [draft, setDraft] = useState("");
  const insets = useSafeAreaInsets();

  return (
    <MockGate>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Page tab="ask" contentStyle={{ paddingBottom: TAB_CLEARANCE + insets.bottom + 72 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar pet={pet} size={48} />
            <Eyebrow>Petwealth care team</Eyebrow>
          </View>
          <Display size={44} style={{ marginTop: 12 }}>
            {`Ask about ${pet.name}`}
          </Display>
          <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
            {`Questions about ${pet.name}'s results or plan. We reply with answers grounded in ${pet.pron} results, and point you to ${pet.pron} vet when it's their call.`}
          </T>

          <View style={{ marginTop: 20, gap: 8 }}>
            {ASK_SUGGESTIONS.map((q) => (
              <Pressable
                key={q}
                accessibilityRole="button"
                onPress={() => setDraft(q)}
                style={{ alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: v2.ringLine, backgroundColor: "#FFFFFF", paddingHorizontal: 16, paddingVertical: 10 }}
              >
                <T weight="medium" size={14.5} style={{ lineHeight: 19 }}>
                  {q}
                </T>
              </Pressable>
            ))}
          </View>

          <View style={{ marginTop: 28, gap: 12 }}>
            {THREAD.map((m, i) =>
              m.from === "you" ? (
                <View key={i} style={{ alignSelf: "flex-end", maxWidth: "82%", borderRadius: 22, borderBottomRightRadius: 6, backgroundColor: v2.teal, paddingHorizontal: 16, paddingVertical: 12 }}>
                  <T size={15} color="#FFFFFF" style={{ lineHeight: 22 }}>
                    {m.text}
                  </T>
                </View>
              ) : (
                <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "flex-end", maxWidth: "90%" }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: v2.lilac, alignItems: "center", justifyContent: "center" }}>
                    <HeartPulse size={16} color={v2.ink} />
                  </View>
                  <View style={{ flexShrink: 1, borderRadius: 22, borderBottomLeftRadius: 6, backgroundColor: "#FFFFFF", paddingHorizontal: 16, paddingVertical: 12, ...softShadow }}>
                    <T weight="bold" size={12} color={v2.body} style={{ letterSpacing: 0.4 }}>
                      Petwealth care team
                    </T>
                    <T size={15} style={{ marginTop: 2, lineHeight: 22 }}>
                      {m.text}
                    </T>
                  </View>
                </View>
              ),
            )}
          </View>

          <MockNote>Mockup: Ask isn't wired. The thread is sample copy for review, and nothing you type is sent.</MockNote>
        </Page>

        {/* Input bar, above the tab bar */}
        <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom, 12) + 84 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "#FFFFFF", paddingLeft: 18, paddingRight: 6, paddingVertical: 6, borderWidth: 1, borderColor: v2.ringLine, ...softShadow }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={`Ask about ${pet.name}'s health`}
              placeholderTextColor="#8A847B"
              style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15.5, color: v2.ink, paddingVertical: 8 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              onPress={() => setDraft("")}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: draft ? v2.teal : "rgba(14,70,85,0.3)", alignItems: "center", justifyContent: "center" }}
            >
              <ArrowUp size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </MockGate>
  );
}
