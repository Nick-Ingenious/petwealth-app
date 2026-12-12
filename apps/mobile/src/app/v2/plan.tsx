import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Stack } from "expo-router";
import Svg, { Circle, Path } from "react-native-svg";
import { T } from "@/components/ui";
import { JOURNEY, STATUS, petById } from "@/components/v2/data";
import { Avatar, Button, Card, CheckCircle, Display, Eyebrow, MockGate, MockNote, Page, SectionTitle, v2 } from "@/components/v2/ui";
import { statusBar } from "@/lib/status-bar";

const MINT = "#6FD3A0";
const STREAK = 12;
const GOAL = 30;

export default function V2Plan() {
  const pet = petById("kaia");
  const [done, setDone] = useState(() => JOURNEY.plan.map((p) => p.done));
  const doneCount = done.filter(Boolean).length;

  return (
    <MockGate>
      <Stack.Screen options={statusBar("light")} />
      <Page tab="plan" dark>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
          <View style={{ flex: 1 }}>
            <Eyebrow light>{JOURNEY.yearLabel}</Eyebrow>
            <Display size={40} color="#FFFFFF" style={{ marginTop: 6 }}>
              {`${pet.name}'s health journey`}
            </Display>
          </View>
          <ProgressAvatar progress={doneCount / JOURNEY.plan.length} />
        </View>

        {/* Stat tiles */}
        <View style={{ marginTop: 24, flexDirection: "row", gap: 10 }}>
          {JOURNEY.stats.map((s) => {
            const value = s.label === "plan steps" ? `${doneCount} of ${JOURNEY.plan.length}` : s.value;
            return (
              <View key={s.label} style={{ flex: 1, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.06)", paddingHorizontal: 14, paddingVertical: 12 }}>
                <T weight="bold" size={26} color={"accent" in s && s.accent ? "#FFB07A" : "#FFFFFF"} style={{ lineHeight: 32 }}>
                  {value}
                </T>
                <T size={13.5} color={v2.white70}>
                  {s.label}
                </T>
              </View>
            );
          })}
        </View>

        <WindingTimeline />

        {/* Action plan */}
        <SectionTitle light style={{ marginTop: 8 }}>
          Action plan
        </SectionTitle>
        <Card dark style={{ paddingVertical: 4 }}>
          {JOURNEY.plan.map((p, i) => (
            <Pressable
              key={p.title}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done[i] }}
              onPress={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: "rgba(255,255,255,0.08)" }}
            >
              <CheckCircle done={Boolean(done[i])} light />
              <T size={15.5} color={done[i] ? v2.white70 : "#FFFFFF"} style={{ flex: 1, textDecorationLine: done[i] ? "line-through" : "none" }}>
                {p.title.replace("her vet", `${pet.pron} vet`)}
              </T>
            </Pressable>
          ))}
        </Card>

        {/* Brushing streak */}
        <SectionTitle light style={{ marginTop: 28 }}>
          Brushing streak
        </SectionTitle>
        <Card dark>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <T weight="bold" size={34} color="#FFFFFF" style={{ lineHeight: 40 }}>
              {`Day ${STREAK}`}
            </T>
            <T size={14.5} color={v2.white70}>
              {`of ${GOAL}`}
            </T>
          </View>
          <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {Array.from({ length: GOAL }, (_, i) => (
              <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < STREAK ? MINT : "rgba(255,255,255,0.12)" }} />
            ))}
          </View>
          <T size={14.5} color={v2.white80} style={{ marginTop: 14 }}>
            {`Keep it going tonight. ${GOAL - STREAK} days to the 30-day badge.`}
          </T>
          <Button variant="light" compact style={{ marginTop: 16 }}>
            {"Log tonight's brush"}
          </Button>
        </Card>

        <MockNote light>Mockup: the checklist toggles on this screen only. The streak and dates are sample data.</MockNote>
      </Page>
    </MockGate>
  );
}

/** Pet avatar inside a progress ring (plan steps done). */
function ProgressAvatar({ progress }: { progress: number }) {
  const size = 96;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.15)" strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={MINT}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * Math.max(progress, 0.02)} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Avatar pet={petById("kaia")} size={size - 16} />
    </View>
  );
}

/** Done, now and next steps on a winding path: solid up to now, dotted after. */
function WindingTimeline() {
  const { width } = useWindowDimensions();
  const w = width - 40;
  const gap = 150;
  const top = 44;
  const steps = JOURNEY.steps;
  const pts = steps.map((_, i) => ({ x: i % 2 === 0 ? w * 0.14 : w * 0.86, y: top + i * gap }));
  const h = top + (steps.length - 1) * gap + 56;

  const seg = (i: number) => {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    return `M ${a.x} ${a.y} C ${a.x} ${a.y + gap * 0.55}, ${b.x} ${b.y - gap * 0.55}, ${b.x} ${b.y}`;
  };

  return (
    <View style={{ marginTop: 16, height: h }}>
      <Svg width={w} height={h} style={{ position: "absolute" }}>
        {steps.slice(1).map((s, i) => {
          const solid = s.state !== "next";
          return <Path key={i} d={seg(i)} stroke={solid ? MINT : "rgba(255,255,255,0.45)"} strokeWidth={solid ? 3 : 2.5} strokeDasharray={solid ? undefined : "2 9"} strokeLinecap="round" fill="none" />;
        })}
        {pts.map((p, i) => {
          const s = steps[i]!;
          if (s.state === "done") return <Circle key={i} cx={p.x} cy={p.y} r={10} fill={MINT} />;
          if (s.state === "now")
            return [<Circle key={`${i}g`} cx={p.x} cy={p.y} r={20} fill={STATUS.detected} opacity={0.22} />, <Circle key={i} cx={p.x} cy={p.y} r={12} fill="#FFB07A" />];
          return <Circle key={i} cx={p.x} cy={p.y} r={11} stroke="rgba(255,255,255,0.6)" strokeWidth={2.5} fill="none" />;
        })}
      </Svg>
      {steps.map((s, i) => {
        const p = pts[i]!;
        const left = i % 2 === 0;
        const whenColor = s.state === "done" ? MINT : s.state === "now" ? "#FFB07A" : v2.white70;
        return (
          <View
            key={s.title}
            style={[
              { position: "absolute", top: p.y - 30, width: w * 0.68 },
              left ? { left: p.x + 26 } : { right: w - p.x + 26, alignItems: "flex-end" },
            ]}
          >
            <Eyebrow color={whenColor}>{s.when}</Eyebrow>
            <T weight="semibold" size={18} color="#FFFFFF" style={{ textAlign: left ? "left" : "right", lineHeight: 23 }}>
              {s.title}
            </T>
            <T size={14.5} color={v2.white80} style={{ textAlign: left ? "left" : "right" }}>
              {s.body}
            </T>
          </View>
        );
      })}
    </View>
  );
}
