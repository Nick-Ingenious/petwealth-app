import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import Svg, { Circle, Path } from "react-native-svg";
import { T } from "@/components/ui";
import { ArrowRight, Check, Lock, NotebookPen } from "lucide-react-native";
import {
  JOURNEY,
  logsThisMonth,
  PETS,
  STATUS,
  membershipPerks,
  petById,
  planById,
  previewSteps,
  type JourneyStep,
  type Pet,
} from "@/components/v2/data";
import {
  Avatar,
  Button,
  Card,
  CheckCircle,
  Chip,
  Display,
  Eyebrow,
  MockGate,
  MockNote,
  Page,
  SectionTitle,
  go,
  href,
  money,
  v2,
} from "@/components/v2/ui";
import { statusBar } from "@/lib/status-bar";

const MINT = "#6FD3A0";
const STREAK = 12;
const GOAL = 30;

const LILAC = "#CAB3FF";

export default function V2Plan() {
  const { pet: petId } = useLocalSearchParams<{ pet?: string }>();
  const pet = petById(petId);
  // A pet without a membership sees the same journey as a preview: what joining would add, locked.
  const preview = !pet.member;
  const [done, setDone] = useState(() => JOURNEY.plan.map((p) => p.done));
  /** "Log tonight's brush" adds a day to the streak on this screen only. */
  const [brushed, setBrushed] = useState(false);
  const day = STREAK + (brushed ? 1 : 0);
  const doneCount = done.filter(Boolean).length;

  return (
    <MockGate>
      <Stack.Screen options={statusBar("light")} />
      <Page tab="plan" dark>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
          <View style={{ flex: 1 }}>
            <Eyebrow light>{preview ? "No membership yet" : JOURNEY.yearLabel}</Eyebrow>
            <Display size={40} color="#FFFFFF" style={{ marginTop: 6 }}>
              {`${pet.name}'s health journey`}
            </Display>
          </View>
          <ProgressAvatar pet={pet} progress={preview ? null : doneCount / JOURNEY.plan.length} />
        </View>
        <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
          {PETS.map((p) => (
            <Chip
              key={p.id}
              label={p.name}
              on={p.id === pet.id}
              light
              onPress={() => router.replace(href(`/plan?pet=${p.id}`))}
            />
          ))}
        </View>

        {preview ? (
          <>
            <T size={15.5} color={v2.white80} style={{ marginTop: 20, lineHeight: 23 }}>
              {`Here's ${pet.name}'s year with a membership: a full baseline, a follow-up at month 6 and a plan that keeps up with every result.`}
            </T>
            <WindingTimeline steps={previewSteps(pet)} preview />
            <JoinCard pet={pet} />
            <MockNote
              light
            >{`Mockup: ${pet.name}'s first step is sample data. Membership dates start from the day you join.`}</MockNote>
          </>
        ) : (
          <>
            {/* Stat tiles */}
            <View style={{ marginTop: 24, flexDirection: "row", gap: 10 }}>
              {JOURNEY.stats.map((s) => {
                const value =
                  s.label === "plan steps" ? `${doneCount} of ${JOURNEY.plan.length}` : s.value;
                return (
                  <View
                    key={s.label}
                    style={{
                      flex: 1,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.12)",
                      backgroundColor: "rgba(255,255,255,0.06)",
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                    }}
                  >
                    <T
                      weight="bold"
                      size={26}
                      color={"accent" in s && s.accent ? "#FFB07A" : "#FFFFFF"}
                      style={{ lineHeight: 32 }}
                    >
                      {value}
                    </T>
                    <T size={13.5} color={v2.white70}>
                      {s.label}
                    </T>
                  </View>
                );
              })}
            </View>

            <WindingTimeline steps={JOURNEY.steps} />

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
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                    paddingVertical: 14,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: "rgba(255,255,255,0.08)",
                  }}
                >
                  <CheckCircle done={Boolean(done[i])} light />
                  <T
                    size={15.5}
                    color={done[i] ? v2.white70 : "#FFFFFF"}
                    style={{ flex: 1, textDecorationLine: done[i] ? "line-through" : "none" }}
                  >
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
                  {`Day ${day}`}
                </T>
                <T size={14.5} color={v2.white70}>
                  {`of ${GOAL}`}
                </T>
              </View>
              <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {Array.from({ length: GOAL }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 7,
                      backgroundColor: i < day ? MINT : "rgba(255,255,255,0.12)",
                    }}
                  />
                ))}
              </View>
              <T size={14.5} color={v2.white80} style={{ marginTop: 14 }}>
                {brushed
                  ? `Nice work. ${GOAL - day} days to the 30-day badge.`
                  : `Keep it going tonight. ${GOAL - day} days to the 30-day badge.`}
              </T>
              {brushed ? (
                <View
                  accessibilityLiveRegion="polite"
                  style={{ marginTop: 16, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", paddingLeft: 20, paddingRight: 6 }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Check size={16} color={MINT} strokeWidth={3} />
                    <T weight="semibold" size={15.5} color="#FFFFFF">
                      Logged for tonight
                    </T>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => setBrushed(false)} hitSlop={8} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14 }}>
                    <T weight="semibold" size={14.5} color={v2.white80}>
                      Undo
                    </T>
                  </Pressable>
                </View>
              ) : (
                <Button variant="light" compact style={{ marginTop: 16 }} onPress={() => setBrushed(true)}>
                  {"Log tonight's brush"}
                </Button>
              )}
            </Card>

            {/* Health log */}
            <Card dark onPress={() => go(pet.id === "kaia" ? "/log/poop" : `/log/poop?pet=${pet.id}`)} label="Log an irregular poop" style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(202,179,255,0.2)", alignItems: "center", justifyContent: "center" }}>
                <NotebookPen size={20} color={v2.lilac} />
              </View>
              <View style={{ flex: 1 }}>
                <T weight="bold" size={16} color="#FFFFFF">
                  Something off?
                </T>
                <T size={14} color={v2.white70} style={{ lineHeight: 20 }}>
                  {`Log an irregular poop: when it happened and what ${pet.name} ate.`}
                </T>
              </View>
              <ArrowRight size={20} color={v2.white70} />
            </Card>
            {logsThisMonth(pet.id) ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => go(`/results?pet=${pet.id}`)}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8 }}
              >
                <T weight="semibold" size={14.5} color={v2.white70}>
                  {`${logsThisMonth(pet.id)} logged this month`}
                </T>
                <T weight="semibold" size={14.5} color={v2.white70} style={{ textDecorationLine: "underline" }}>
                  {`See ${pet.name}'s health log`}
                </T>
              </Pressable>
            ) : null}

            <MockNote light>
              Mockup: the checklist and brush log work on this screen only. The streak and dates are
              sample data.
            </MockNote>
          </>
        )}
      </Page>
    </MockGate>
  );
}

/** Pet avatar inside a progress ring (plan steps done). */
function ProgressAvatar({ pet, progress }: { pet: Pet; progress: number | null }) {
  const size = 96;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.15)"
          strokeWidth={stroke}
          fill="none"
        />
        {progress === null ? null : (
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
        )}
      </Svg>
      <Avatar pet={pet} size={size - 16} />
    </View>
  );
}

/** Done, now and next steps on a winding path: solid up to now, dotted after. In a preview the path is lilac and the steps locked. */
function WindingTimeline({ steps, preview }: { steps: JourneyStep[]; preview?: boolean }) {
  const { width } = useWindowDimensions();
  const w = width - 40;
  const gap = 150;
  const top = 44;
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
          const solid = s.state !== "next" && s.state !== "locked";
          return (
            <Path
              key={i}
              d={seg(i)}
              stroke={solid ? MINT : preview ? "rgba(202,179,255,0.6)" : "rgba(255,255,255,0.45)"}
              strokeWidth={solid ? 3 : 2.5}
              strokeDasharray={solid ? undefined : "2 9"}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}
        {pts.map((p, i) => {
          const s = steps[i]!;
          if (s.state === "done") return <Circle key={i} cx={p.x} cy={p.y} r={10} fill={MINT} />;
          if (s.state === "now")
            return [
              <Circle
                key={`${i}g`}
                cx={p.x}
                cy={p.y}
                r={20}
                fill={STATUS.detected}
                opacity={0.22}
              />,
              <Circle key={i} cx={p.x} cy={p.y} r={12} fill="#FFB07A" />,
            ];
          if (s.state === "locked")
            return (
              <Circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={17}
                stroke={LILAC}
                strokeWidth={2}
                strokeDasharray="4 4"
                fill="#2A2F55"
              />
            );
          return (
            <Circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={11}
              stroke="rgba(255,255,255,0.6)"
              strokeWidth={2.5}
              fill="none"
            />
          );
        })}
      </Svg>
      {steps.map((s, i) => {
        const p = pts[i]!;
        const left = i % 2 === 0;
        const whenColor =
          s.state === "done"
            ? MINT
            : s.state === "now"
              ? "#FFB07A"
              : s.state === "locked"
                ? LILAC
                : v2.white70;
        return [
          s.state === "locked" ? (
            <View
              key={`${s.title}-lock`}
              pointerEvents="none"
              style={{ position: "absolute", left: p.x - 8, top: p.y - 8 }}
            >
              <Lock size={16} color={LILAC} strokeWidth={2.25} />
            </View>
          ) : null,
          <View
            key={s.title}
            style={[
              { position: "absolute", top: p.y - 30, width: w * 0.68 },
              left ? { left: p.x + 26 } : { right: w - p.x + 26, alignItems: "flex-end" },
            ]}
          >
            <Eyebrow color={whenColor}>{s.when}</Eyebrow>
            <T
              weight="semibold"
              size={18}
              color="#FFFFFF"
              style={{ textAlign: left ? "left" : "right", lineHeight: 23 }}
            >
              {s.title}
            </T>
            <T size={14.5} color={v2.white80} style={{ textAlign: left ? "left" : "right" }}>
              {s.body}
            </T>
          </View>,
        ];
      })}
    </View>
  );
}

/** What membership adds, and the way in. */
function JoinCard({ pet }: { pet: Pet }) {
  const plan = planById("complete");
  return (
    <View style={{ marginTop: 8, borderRadius: 28, backgroundColor: "#F1EBFF", padding: 20 }}>
      <Eyebrow>Comes with membership</Eyebrow>
      <T
        weight="bold"
        size={22}
        style={{ marginTop: 4, lineHeight: 27 }}
      >{`Unlock ${pet.name}'s year`}</T>
      <View style={{ marginTop: 16, gap: 16 }}>
        {membershipPerks(pet).map((p) => (
          <View key={p.title} style={{ flexDirection: "row", gap: 12 }}>
            <View
              style={{
                marginTop: 2,
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: LILAC,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Check size={14} color={v2.ink} strokeWidth={3} />
            </View>
            <View style={{ flex: 1 }}>
              <T weight="bold" size={15.5}>
                {p.title}
              </T>
              <T size={14} color={v2.body} style={{ lineHeight: 21 }}>
                {p.body}
              </T>
            </View>
          </View>
        ))}
      </View>
      <View
        style={{
          marginTop: 20,
          borderTopWidth: 1,
          borderTopColor: "rgba(25,36,43,0.1)",
          paddingTop: 16,
          flexDirection: "row",
          alignItems: "baseline",
          flexWrap: "wrap",
        }}
      >
        <T weight="bold" size={20}>
          {money(plan.price)}
        </T>
        <T size={15}>{" a year · "}</T>
        <T weight="semibold" size={15} color="#155C36">{`save ${money(plan.save)}`}</T>
      </View>
      <Button arrow style={{ marginTop: 16 }} onPress={() => go(`/membership?pet=${pet.id}`)}>
        {`Add ${pet.name} to membership`}
      </Button>
      <Pressable
        accessibilityRole="link"
        onPress={() => go(`/membership?pet=${pet.id}&plan=essentials`)}
        style={{ marginTop: 12, alignItems: "center", paddingVertical: 6 }}
      >
        <T weight="semibold" size={14.5} color={v2.teal}>
          Or test twice a year with Essentials
        </T>
      </Pressable>
    </View>
  );
}
