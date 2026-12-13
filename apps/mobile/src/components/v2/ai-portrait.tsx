import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Sparkles } from "lucide-react-native";
import { T } from "@/components/ui";
import { softShadow, v2 } from "./ui";

export type Look = "sky" | "portrait";

const LOOKS: { id: Look; label: string; sub: string }[] = [
  { id: "sky", label: "Sky gaze", sub: "Looking up at a soft evening sky" },
  { id: "portrait", label: "Portrait", sub: "Facing you, on a soft plain background" },
];

const TRIES = 3;

/**
 * Mockup of the AI-styled pet photo. No AI runs here: the look is a light and color wash over the
 * photo itself, so the flow can be reviewed. The real version sends the photo to an image model.
 */
export function StyledPhoto({ uri, look, size }: { uri: string; look: Look; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}>
      <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" />
      <LinearGradient
        colors={
          look === "sky"
            ? ["rgba(25,36,43,0.28)", "rgba(127,149,168,0.12)", "rgba(232,180,136,0.45)"]
            : ["rgba(248,242,234,0.18)", "rgba(248,242,234,0.05)", "rgba(214,200,184,0.5)"]
        }
        locations={[0, 0.45, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
    </View>
  );
}

function Btn({ label, onPress, primary, disabled }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: primary ? 52 : 44,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 8,
        backgroundColor: primary ? v2.ink : "#FFFFFF",
        borderWidth: primary ? 0 : 1,
        borderColor: v2.ringLine,
      }}
    >
      <T weight="semibold" size={primary ? 15.5 : 14.5} color={primary ? "#FFFFFF" : disabled ? "rgba(74,85,101,0.6)" : v2.teal}>
        {label}
      </T>
    </Pressable>
  );
}

/**
 * After a new photo is picked: choose a look, make it, compare with the original, then use it,
 * try again (3 tries) or keep the original.
 */
export function AiPortrait({ uri, name, onUse }: { uri: string; name?: string; onUse: (look: Look | null) => void }) {
  const [look, setLook] = useState<Look>("sky");
  const [stage, setStage] = useState<"choose" | "making" | "done">("choose");
  const [tries, setTries] = useState(0);
  const who = name ? `${name}'s` : "your pet's";

  useEffect(() => {
    if (stage !== "making") return;
    const t = setTimeout(() => setStage("done"), 1600);
    return () => clearTimeout(t);
  }, [stage]);

  const make = () => {
    setTries((n) => n + 1);
    setStage("making");
  };

  return (
    <View accessibilityLiveRegion="polite" style={{ marginTop: 20, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 20, ...softShadow }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Sparkles size={20} color={v2.teal} />
        <T weight="bold" size={17} accessibilityRole="header">
          Make it a portrait
        </T>
      </View>
      <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 21 }}>
        {`AI cleans up the background and lighting. We ask it to keep ${who} face, coat and markings true to life.`}
      </T>

      {stage === "choose" ? (
        <>
          <View accessibilityRole="radiogroup" style={{ marginTop: 16, flexDirection: "row", gap: 10 }}>
            {LOOKS.map((l) => {
              const on = look === l.id;
              return (
                <Pressable
                  key={l.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setLook(l.id)}
                  style={{ flex: 1, alignItems: "center", gap: 8, borderRadius: 20, padding: 12, borderWidth: on ? 2 : 1, borderColor: on ? v2.teal : v2.ringLine, backgroundColor: on ? "rgba(14,70,85,0.06)" : "#FFFFFF" }}
                >
                  <StyledPhoto uri={uri} look={l.id} size={80} />
                  <T weight="semibold" size={14.5}>
                    {l.label}
                  </T>
                  <T size={12.5} color={v2.body} style={{ textAlign: "center", lineHeight: 17 }}>
                    {l.sub}
                  </T>
                </Pressable>
              );
            })}
          </View>
          <View style={{ marginTop: 16, flexDirection: "row" }}>
            <Btn primary label="Make it a portrait" onPress={make} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => onUse(null)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 }}>
            <T weight="semibold" size={14.5} color={v2.body}>
              Keep my original
            </T>
          </Pressable>
        </>
      ) : (
        <>
          <View style={{ marginTop: 16, flexDirection: "row", justifyContent: "space-around" }}>
            <View style={{ alignItems: "center" }}>
              <Image source={{ uri }} style={{ width: 112, height: 112, borderRadius: 56 }} contentFit="cover" accessibilityLabel="Your photo" />
              <T weight="semibold" size={13} color={v2.body} style={{ marginTop: 8 }}>
                Your photo
              </T>
            </View>
            <View style={{ alignItems: "center" }}>
              {stage === "making" ? (
                <LinearGradient colors={[v2.lilacSoft, v2.stone]} style={{ width: 112, height: 112, borderRadius: 56, alignItems: "center", justifyContent: "center" }}>
                  <Sparkles size={24} color={v2.teal} />
                </LinearGradient>
              ) : (
                <StyledPhoto uri={uri} look={look} size={112} />
              )}
              <T weight="semibold" size={13} color={v2.body} style={{ marginTop: 8 }}>
                {stage === "making" ? "Styling the photo" : "AI-styled"}
              </T>
            </View>
          </View>
          {stage === "done" ? (
            <>
              <View style={{ marginTop: 20, flexDirection: "row" }}>
                <Btn primary label="Use this" onPress={() => onUse(look)} />
              </View>
              <View style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
                <Btn label={tries >= TRIES ? "No tries left" : `Try again (${TRIES - tries} left)`} onPress={make} disabled={tries >= TRIES} />
                <Btn label="Keep my original" onPress={() => onUse(null)} />
              </View>
              <Pressable accessibilityRole="button" onPress={() => setStage("choose")} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 }}>
                <T weight="semibold" size={13.5} color={v2.body} style={{ textDecorationLine: "underline" }}>
                  Pick a different look
                </T>
              </Pressable>
            </>
          ) : null}
        </>
      )}
      <T size={12.5} color={v2.body} style={{ marginTop: 12, lineHeight: 18 }}>
        To make this, your photo is sent to our AI partner. We keep your original either way.
      </T>
      <View style={{ marginTop: 8, borderRadius: 12, backgroundColor: v2.stone, paddingHorizontal: 12, paddingVertical: 8 }}>
        <T size={12.5} color={v2.body} style={{ lineHeight: 18 }}>
          Mockup: no AI runs here. The styled picture is a light and color wash on your photo to show the flow.
        </T>
      </View>
    </View>
  );
}
