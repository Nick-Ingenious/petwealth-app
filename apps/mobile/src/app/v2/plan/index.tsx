import { useState } from "react";
import { Pressable, ScrollView, TextInput, View, useWindowDimensions, type ViewStyle } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Circle, Path } from "react-native-svg";
import { ArrowRight, Check, Trash2 } from "lucide-react-native";
import { MEMBERSHIP_PLAN_INFO, PET_LOG_NOTE_MAX, PET_SYMPTOMS, dayLabel, dollars, relativeDay, weekdayLetter } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Plan } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { fonts } from "@/lib/theme";
import { Avatar, Display, Eyebrow, Page, PageLoading, go, href, softShadow, v2 } from "@/components/v2/ui";

/**
 * v2 Plan ("Kaia's health journey"): a dark screen with the pet's year so far and what's next, the
 * action plan checklist, the brushing streak and the daily log. Mirrors the portal's /v2/plan and
 * reads the same service (GET v2/plan).
 */

const MINT = "#5FC9C4";
const PEACH = "#FFB27A";
const white = (a: number) => `rgba(255,255,255,${a})`;

type Step = V2Plan["timeline"][number];
type NewLog = { kind: "symptom" | "note"; symptom?: string; note: string };

export default function V2PlanScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ pet?: string }>();
  const key = keys.v2Plan(params.pet);
  const plan = useQuery({ queryKey: key, queryFn: () => api.get<V2Plan>(`v2/plan${params.pet ? `?pet=${encodeURIComponent(params.pet)}` : ""}`) });
  const pull = usePullRefresh(() => plan.refetch());
  const [error, setError] = useState<string | null>(null);

  /** Save a change: it shows straight away, then the plan reloads from the server (timeline and stats follow). */
  const save = useMutation({
    mutationFn: (m: { path: string; body?: unknown; del?: boolean }) => (m.del ? api.del(m.path) : api.post(m.path, m.body)),
    onError: (e) => setError(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["v2", "plan"] }),
  });
  const optimistic = (fn: (p: V2Plan) => V2Plan) => qc.setQueryData<V2Plan>(key, (p) => (p ? fn(p) : p));

  if (plan.isPending) return <PageLoading />;
  if (plan.isError) return <LoadError message={errorMessage(plan.error)} onRetry={() => plan.refetch()} />;

  const data = plan.data;
  const pet = data.pet;
  if (!pet) {
    return (
      <Page tab="plan" dark>
        <Eyebrow light>{data.eyebrow}</Eyebrow>
        <Display size={40} color="#FFFFFF" style={{ marginTop: 8 }}>
          {"Your pet's health journey"}
        </Display>
        <T size={15.5} color={white(0.8)} style={{ marginTop: 12, lineHeight: 23 }}>
          Add your pet to start a plan: results, next steps and a daily log, all in one place.
        </T>
        <WhitePill label="Add your pet" onPress={() => router.push("/pets/new")} style={{ marginTop: 24 }} />
      </Page>
    );
  }

  const toggleItem = (itemKey: string, checked: boolean) => {
    setError(null);
    optimistic((p) => {
      const items = p.items.map((i) => (i.key === itemKey ? { ...i, done: checked } : i));
      return { ...p, items, stats: { ...p.stats, stepsDone: items.filter((i) => i.done).length } };
    });
    save.mutate({ path: `v2/plan/${pet.id}/items`, body: { itemKey, checked } });
  };
  const toggleBrush = (day: string, brushed: boolean) => {
    setError(null);
    optimistic((p) => {
      const today = day === p.today;
      const current = today ? Math.max(0, p.brush.current + (brushed ? 1 : -1)) : p.brush.current;
      const week = p.brush.week.map((d) => (d.day === day ? { ...d, brushed } : d));
      return { ...p, brush: { ...p.brush, current, best: Math.max(p.brush.best, current), brushedToday: today ? brushed : p.brush.brushedToday, week } };
    });
    save.mutate({ path: `v2/plan/${pet.id}/brush`, body: { day, brushed } });
  };
  const addLog = async (body: NewLog) => {
    setError(null);
    await save.mutateAsync({ path: `v2/plan/${pet.id}/logs`, body });
  };
  const deleteLog = (id: string) => {
    setError(null);
    optimistic((p) => ({ ...p, logs: p.logs.filter((l) => l.id !== id) }));
    save.mutate({ path: `v2/plan/logs/${id}`, del: true });
  };

  const progress = data.stats.stepsTotal ? data.stats.stepsDone / data.stats.stepsTotal : null;

  return (
    <Page tab="plan" dark refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Eyebrow light>{data.eyebrow}</Eyebrow>
          <Display size={38} color="#FFFFFF" style={{ marginTop: 8 }} accessibilityRole="header">
            {`${pet.name}'s health journey`}
          </Display>
        </View>
        <ProgressAvatar pet={pet} progress={progress} />
      </View>

      {data.pets.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {data.pets.map((p) => {
            const on = p.id === pet.id;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => router.setParams({ pet: p.id })}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 999, backgroundColor: on ? "#FFFFFF" : "transparent", borderWidth: on ? 0 : 1, borderColor: white(0.25) }}
              >
                <T weight="semibold" size={14.5} color={on ? v2.ink : white(0.8)}>
                  {p.name}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <Stats stats={data.stats} />
      <Timeline steps={data.timeline} />

      {error ? (
        <T size={14} color={PEACH} accessibilityRole="alert" style={{ marginBottom: 12 }}>
          {error}
        </T>
      ) : null}

      <ActionPlan petName={pet.name} items={data.items} onToggle={toggleItem} />
      <BrushCard petName={pet.name} brush={data.brush} today={data.today} onToggle={toggleBrush} />
      <LogCard petName={pet.name} logs={data.logs} today={data.today} saving={save.isPending} onSave={addLog} onDelete={deleteLog} />
      {data.membership ? null : <JoinCard pet={pet} />}
    </Page>
  );
}

// Header

function ProgressAvatar({ pet, progress }: { pet: { name: string; photoUrl: string | null }; progress: number | null }) {
  const size = 96;
  const stroke = 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
      accessible={progress !== null}
      accessibilityLabel={progress === null ? undefined : `${Math.round(progress * 100)}% of plan steps done`}
    >
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={white(0.15)} strokeWidth={stroke} fill="none" />
        {progress ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={MINT}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c * progress} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <Avatar pet={pet} size={size - 16} />
    </View>
  );
}

function Stats({ stats }: { stats: V2Plan["stats"] }) {
  const tiles = [
    { value: String(stats.testsDone), label: stats.testsDone === 1 ? "test done" : "tests done", color: "#FFFFFF" },
    { value: String(stats.toReview), label: "to review", color: stats.toReview ? PEACH : "#FFFFFF" },
    { value: stats.stepsTotal ? `${stats.stepsDone} of ${stats.stepsTotal}` : "0", label: "plan steps", color: stats.stepsTotal ? MINT : "#FFFFFF" },
  ];
  return (
    <View style={{ marginTop: 24, flexDirection: "row", gap: 10 }}>
      {tiles.map((t) => (
        <View key={t.label} accessible accessibilityLabel={`${t.value} ${t.label}`} style={{ flex: 1, borderRadius: 20, borderWidth: 1, borderColor: white(0.1), backgroundColor: white(0.07), paddingHorizontal: 14, paddingVertical: 14 }}>
          <T weight="bold" size={24} color={t.color} numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: 30 }}>
            {t.value}
          </T>
          <T size={13.5} color={white(0.7)}>
            {t.label}
          </T>
        </View>
      ))}
    </View>
  );
}

// Timeline

/** Done, now and next on a winding path: solid up to the last step that's done or happening, dotted after. */
function Timeline({ steps }: { steps: Step[] }) {
  const { width } = useWindowDimensions();
  if (!steps.length) return null;
  const w = Math.min(width - 40, 420);
  const gap = 150;
  const top = 36;
  const pts = steps.map((_, i) => ({ x: i % 2 === 0 ? 22 : w - 22, y: top + i * gap }));
  const h = top + (steps.length - 1) * gap + 70;
  const lastLive = steps.reduce((n, s, i) => (s.state === "next" ? n : i), 0);
  const seg = (i: number) => {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    return `M ${a.x} ${a.y} C ${a.x} ${a.y + gap * 0.95}, ${b.x} ${b.y - gap * 0.95}, ${b.x} ${b.y}`;
  };
  return (
    <View style={{ marginTop: 28, marginBottom: 8, height: h, width: w, alignSelf: "center" }}>
      <Svg width={w} height={h} style={{ position: "absolute" }}>
        {steps.slice(1).map((_, i) =>
          i < lastLive ? (
            <Path key={i} d={seg(i)} stroke={MINT} strokeWidth={3} strokeLinecap="round" fill="none" />
          ) : (
            <Path key={i} d={seg(i)} stroke={white(0.4)} strokeWidth={2.5} strokeDasharray="2 9" strokeLinecap="round" fill="none" />
          ),
        )}
        {pts.map((p, i) => {
          const s = steps[i]!;
          if (s.state === "done") return <Circle key={i} cx={p.x} cy={p.y} r={12} fill={MINT} />;
          if (s.state === "now") return <Circle key={i} cx={p.x} cy={p.y} r={13} fill={PEACH} stroke="rgba(255,178,122,0.3)" strokeWidth={10} />;
          return <Circle key={i} cx={p.x} cy={p.y} r={11} fill="#173540" stroke={white(0.5)} strokeWidth={2} />;
        })}
      </Svg>
      {steps.map((s, i) => {
        const p = pts[i]!;
        const left = i % 2 === 0;
        const labelW = w - 22 - 44;
        const align = left ? ("left" as const) : ("right" as const);
        const tone = s.state === "done" ? MINT : s.state === "now" ? PEACH : white(0.6);
        const prefix = s.state === "done" ? "Done" : s.state === "now" ? "Now" : "Next";
        const label = `${prefix}: ${s.when}, ${s.title}. ${s.body}`;
        const style: ViewStyle = { position: "absolute", top: p.y - 12, width: labelW, ...(left ? { left: 52 } : { right: 52 }) };
        const body = (
          <>
            <T weight="bold" size={12.5} color={tone} style={{ letterSpacing: 1.5, textTransform: "uppercase", lineHeight: 17, textAlign: align }}>
              {s.when}
            </T>
            <T weight="semibold" size={18} color={s.state === "next" ? white(0.85) : "#FFFFFF"} style={{ lineHeight: 23, textAlign: align }}>
              {s.title}
            </T>
            <T size={14.5} color={white(0.7)} style={{ lineHeight: 20, marginTop: 2, textAlign: align }}>
              {s.body}
            </T>
          </>
        );
        return s.link ? (
          <Pressable key={i} accessibilityRole="link" accessibilityLabel={label} onPress={() => go(s.link!.replace(/^\/v2/, ""))} style={style}>
            {body}
          </Pressable>
        ) : (
          <View key={i} accessible accessibilityLabel={label} style={style}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

// Cards

const darkCard: ViewStyle = { borderRadius: 28, padding: 20, borderWidth: 1, borderColor: white(0.1), backgroundColor: white(0.06), marginTop: 16 };

function Tick({ on }: { on: boolean }) {
  return (
    <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: on ? MINT : "transparent", borderWidth: on ? 0 : 2, borderColor: white(0.35) }}>
      {on ? <Check size={16} strokeWidth={3} color={v2.ink} /> : null}
    </View>
  );
}

function CardTitle({ title, right }: { title: string; right?: string | null }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <T weight="bold" size={19} color="#FFFFFF" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {title}
      </T>
      {right ? (
        <T size={14} color={white(0.7)}>
          {right}
        </T>
      ) : null}
    </View>
  );
}

function ActionPlan({ petName, items, onToggle }: { petName: string; items: V2Plan["items"]; onToggle: (key: string, checked: boolean) => void }) {
  const done = items.filter((i) => i.done).length;
  return (
    <View style={{ ...darkCard, marginTop: 0, paddingVertical: 16 }}>
      <CardTitle title={`${petName}'s action plan`} right={items.length ? `${done} of ${items.length} done` : null} />
      {items.length ? (
        items.map((i, n) => (
          <Pressable
            key={i.key}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: i.done }}
            accessibilityLabel={i.title}
            onPress={() => onToggle(i.key, !i.done)}
            style={{ flexDirection: "row", alignItems: "flex-start", gap: 14, paddingVertical: 14, borderTopWidth: n ? 1 : 0, borderTopColor: white(0.08), marginTop: n ? 0 : 6 }}
          >
            <Tick on={i.done} />
            <View style={{ flex: 1, paddingTop: 2 }}>
              <T weight="semibold" size={15.5} color={i.done ? white(0.55) : "#FFFFFF"} style={{ lineHeight: 22, textDecorationLine: i.done ? "line-through" : "none" }}>
                {i.title}
              </T>
              {i.body && !i.done ? (
                <T size={14} color={white(0.7)} style={{ lineHeight: 21, marginTop: 2 }}>
                  {i.body}
                </T>
              ) : null}
            </View>
          </Pressable>
        ))
      ) : (
        <T size={15} color={white(0.75)} style={{ marginTop: 8, lineHeight: 23 }}>
          Nothing to act on right now. When a result shows something to look at, the next steps show up here.
        </T>
      )}
    </View>
  );
}

function BrushCard({ petName, brush, today, onToggle }: { petName: string; brush: V2Plan["brush"]; today: string; onToggle: (day: string, brushed: boolean) => void }) {
  return (
    <View style={darkCard}>
      <CardTitle title="Brushing streak" right={brush.best > 1 ? `Best: ${brush.best} days` : null} />
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 12 }} accessible accessibilityLabel={`${brush.current} ${brush.current === 1 ? "day" : "days"} in a row`}>
        <T weight="bold" size={40} color="#FFFFFF" style={{ lineHeight: 46, letterSpacing: -0.8 }}>
          {brush.current}
        </T>
        <T weight="semibold" size={17} color={white(0.75)}>
          {brush.current === 1 ? "day in a row" : "days in a row"}
        </T>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 18 }}>
        {brush.week.map((d) => {
          const isToday = d.day === today;
          return (
            <View key={d.day} style={{ alignItems: "center", gap: 6 }}>
              <T weight="semibold" size={12} color={isToday ? "#FFFFFF" : white(0.6)}>
                {weekdayLetter(d.day)}
              </T>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: d.brushed }}
                accessibilityLabel={`${dayLabel(d.day)}: ${d.brushed ? "brushed" : "not brushed"}`}
                hitSlop={2}
                onPress={() => onToggle(d.day, !d.brushed)}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: d.brushed ? MINT : "transparent",
                  borderWidth: d.brushed ? 0 : 2,
                  borderColor: isToday ? white(0.6) : white(0.2),
                  borderStyle: isToday && !d.brushed ? "dashed" : "solid",
                }}
              >
                {d.brushed ? <Check size={16} strokeWidth={3} color={v2.ink} /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>
      {brush.brushedToday ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Takes today's brush back off"
          onPress={() => onToggle(today, false)}
          style={{ marginTop: 18, minHeight: 52, borderRadius: 999, backgroundColor: white(0.1), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}
        >
          <Check size={16} strokeWidth={3} color="#FFFFFF" />
          <T weight="semibold" size={16} color="#FFFFFF">
            Brushed today
          </T>
        </Pressable>
      ) : (
        <WhitePill label={`Log today's brush for ${petName}`} onPress={() => onToggle(today, true)} style={{ marginTop: 18 }} />
      )}
      <T size={13} color={white(0.6)} style={{ marginTop: 12, textAlign: "center" }}>
        Forgot a day? Tap it above.
      </T>
    </View>
  );
}

function WhitePill({ label, onPress, style }: { label: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [{ minHeight: 52, borderRadius: 999, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 20, opacity: pressed ? 0.85 : 1 }, style]}
    >
      <T weight="semibold" size={16} color={v2.teal}>
        {label}
      </T>
    </Pressable>
  );
}

function LogCard({
  petName,
  logs,
  today,
  saving,
  onSave,
  onDelete,
}: {
  petName: string;
  logs: V2Plan["logs"];
  today: string;
  saving: boolean;
  onSave: (body: NewLog) => Promise<void>;
  onDelete: (id: string) => void;
}) {
  const [symptom, setSymptom] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const canSave = Boolean(symptom || note.trim()) && !saving;
  const noteLabel = symptom ? "Add a note (optional)" : "Or write a note";

  const submit = async () => {
    setSaved(false);
    try {
      await onSave(symptom ? { kind: "symptom", symptom, note } : { kind: "note", note });
      setSymptom(null);
      setNote("");
      setSaved(true);
    } catch {
      // The screen shows the error above the cards.
    }
  };

  return (
    <View style={{ borderRadius: 28, padding: 20, backgroundColor: "#FFFFFF", marginTop: 16, ...softShadow }}>
      <T weight="bold" size={19} accessibilityRole="header">{`Log for ${petName}`}</T>
      <T size={14.5} color={v2.body} style={{ marginTop: 4, lineHeight: 21 }}>
        Noticed something? Log it so you and your vet can spot patterns.
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }} accessibilityRole="radiogroup">
        {PET_SYMPTOMS.map((s) => {
          const on = symptom === s.id;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setSymptom(on ? null : s.id)}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: on ? v2.teal : "rgba(25,36,43,0.15)", backgroundColor: on ? v2.teal : "#FFFFFF" }}
            >
              {on ? <Check size={14} strokeWidth={3} color="#FFFFFF" /> : null}
              <T weight="semibold" size={14.5} color={on ? "#FFFFFF" : v2.ink}>
                {s.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      <T weight="semibold" size={14} color={v2.body} style={{ marginTop: 16 }}>
        {noteLabel}
      </T>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={PET_LOG_NOTE_MAX}
        multiline
        placeholder={symptom ? "Once, about an hour after dinner" : "Switched to a softer brush"}
        placeholderTextColor="rgba(74,85,101,0.6)"
        accessibilityLabel={noteLabel}
        style={{ marginTop: 6, minHeight: 72, borderRadius: 20, borderWidth: 1, borderColor: "rgba(25,36,43,0.15)", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16, lineHeight: 22, color: v2.ink, fontFamily: fonts.regular, textAlignVertical: "top" }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={submit}
        style={{ marginTop: 16, minHeight: 52, borderRadius: 999, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center", opacity: canSave ? 1 : 0.4 }}
      >
        <T weight="semibold" size={16} color="#FFFFFF">{`Save to ${petName}'s log`}</T>
      </Pressable>
      {saved ? (
        <T weight="semibold" size={14} color="#155C36" accessibilityRole="alert" style={{ marginTop: 12 }}>{`Saved to ${petName}'s log.`}</T>
      ) : null}
      {logs.length ? (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: v2.line }}>
          {logs.map((l, n) => (
            <View key={l.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingTop: 12, paddingBottom: 4, borderTopWidth: n ? 1 : 0, borderTopColor: v2.line }}>
              <View style={{ flex: 1 }}>
                <T size={15}>
                  <T weight="semibold" size={15}>
                    {l.label}
                  </T>
                  <T size={15} color={v2.body}>{` · ${relativeDay(l.day, today)}`}</T>
                </T>
                {l.note ? (
                  <T size={14} color={v2.body} style={{ marginTop: 2, lineHeight: 21 }}>
                    {l.note}
                  </T>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${l.label}, ${relativeDay(l.day, today)}`}
                onPress={() => onDelete(l.id)}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -10 }}
              >
                <Trash2 size={18} color={v2.body} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A pet without a membership: what a year with one adds. */
function JoinCard({ pet }: { pet: { id: string; name: string } }) {
  const complete = MEMBERSHIP_PLAN_INFO.complete;
  return (
    <View style={{ borderRadius: 28, padding: 20, backgroundColor: "#F1EBFF", marginTop: 16 }}>
      <Eyebrow>Membership</Eyebrow>
      <T weight="bold" size={22} style={{ marginTop: 4, lineHeight: 27 }}>{`Stay ahead of ${pet.name}'s health, all year`}</T>
      <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 21 }}>
        A Complete Health Kit now, a follow-up test at month 6, and a plan that keeps up with every result.
      </T>
      <T size={15} style={{ marginTop: 16 }}>
        <T weight="bold" size={20}>
          {dollars(complete.priceCents)}
        </T>
        {" a year · "}
        <T weight="semibold" size={15} color="#155C36">{`save ${dollars(complete.saveCents)}`}</T>
      </T>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(href(`/membership?pet=${pet.id}`))}
        style={{ marginTop: 16, minHeight: 52, borderRadius: 999, backgroundColor: v2.teal, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}
      >
        <T weight="semibold" size={16} color="#FFFFFF">{`Join for ${pet.name}`}</T>
        <ArrowRight size={16} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
