import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  CreditCard,
  ExternalLink,
  PartyPopper,
  Repeat,
  XCircle,
} from "lucide-react-native";
import {
  MEMBERSHIP_PLAN_INFO,
  PANEL_WORD,
  PLAN_SUMMARY,
  V2_PANEL_NAME,
  dollars,
  kitProgressLine,
  longDate,
  membershipYearProgress,
  month6Line,
  type MembershipPlan,
  type Panel,
} from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Home, type V2MembershipDetail } from "@/lib/api";
import {
  Avatar,
  Back,
  Card,
  Display,
  Eyebrow,
  NextPill,
  Page,
  PageLoading,
  SectionTitle,
  darkGradient,
  go,
  softShadow,
  v2,
} from "@/components/v2/ui";

const CHOICES: Panel[] = ["fecal", "oral", "respiratory"];

/** Manage one pet's membership: the year, what's included, the month 6 pick, and billing (in the store account). */
export default function V2MembershipManageScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ pet?: string; welcome?: string }>();
  const home = useQuery({ queryKey: keys.v2Home, queryFn: () => api.get<V2Home>("v2/home") });
  const petId = params.pet ?? home.data?.pets[0]?.id;
  const detail = useQuery({
    queryKey: keys.v2MembershipManage(petId ?? ""),
    queryFn: () =>
      api.get<V2MembershipDetail>(`v2/membership/${encodeURIComponent(petId!)}/manage`),
    enabled: Boolean(petId),
  });
  const [error, setError] = useState<string | null>(null);
  const pick = useMutation({
    mutationFn: (panel: Panel) =>
      api.post(`v2/membership/${encodeURIComponent(petId!)}/month6`, { panel }),
    onMutate: async (panel) => {
      setError(null);
      const key = keys.v2MembershipManage(petId!);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<V2MembershipDetail>(key);
      if (before?.membership)
        qc.setQueryData(key, {
          ...before,
          membership: { ...before.membership, month6Panel: panel, month6Picked: true },
        });
      return { before };
    },
    onError: (e, _panel, c) => {
      if (c?.before) qc.setQueryData(keys.v2MembershipManage(petId!), c.before);
      setError(errorMessage(e));
    },
    // Home's membership card shows the month 6 test too.
    onSettled: () => qc.invalidateQueries({ queryKey: ["v2", "memberships"] }),
  });

  if (home.isPending) return <PageLoading />;
  if (home.isError)
    return <LoadError message={errorMessage(home.error)} onRetry={() => home.refetch()} />;
  if (!petId) return <Redirect href="/pets/new" />;
  if (detail.isPending) return <PageLoading />;
  if (detail.isError)
    return <LoadError message={errorMessage(detail.error)} onRetry={() => detail.refetch()} />;

  const { pet, membership: m, firstKit, month6Kit, accountUrl } = detail.data;
  const listed = home.data.pets.find((p) => p.id === pet.id);
  const welcome = params.welcome === "1";
  const openAccount = () =>
    WebBrowser.openBrowserAsync(accountUrl, {
      dismissButtonStyle: "close",
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    });

  const header = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Back to={`?pet=${pet.id}`} />
      {listed ? <Avatar pet={listed} size={44} /> : null}
      <Eyebrow style={{ flex: 1 }}>{`${pet.name}'s membership`}</Eyebrow>
    </View>
  );

  if (!m || m.state !== "active") {
    return (
      <Page refreshing={detail.isRefetching} onRefresh={() => detail.refetch()}>
        {header}
        {welcome && !m ? (
          // Checkout went through, but the order hasn't reached us yet (it comes by webhook).
          <Card style={{ marginTop: 24 }}>
            <PartyPopper size={28} color={v2.teal} />
            <T
              weight="bold"
              size={22}
              style={{ marginTop: 12, lineHeight: 28 }}
            >{`Thanks for joining. We're setting up ${pet.name}'s membership.`}</T>
            <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
              It usually takes a minute or two. Pull down to refresh.
            </T>
          </Card>
        ) : (
          <Card style={{ marginTop: 24 }}>
            <T weight="bold" size={22} style={{ lineHeight: 28 }}>
              {m
                ? `${pet.name}'s ${MEMBERSHIP_PLAN_INFO[m.plan].name} membership has ended`
                : `${pet.name} isn't a member yet`}
            </T>
            <T
              size={14.5}
              color={v2.body}
              style={{ marginTop: 8, marginBottom: 20, lineHeight: 22 }}
            >
              Two tests a year, six months apart, so you can spot a change early.
            </T>
            <NextPill onPress={() => go(`/membership?pet=${pet.id}`)}>
              {m ? "Join again" : "See memberships"}
            </NextPill>
          </Card>
        )}
      </Page>
    );
  }

  const info = MEMBERSHIP_PLAN_INFO[m.plan];
  const otherId: MembershipPlan = m.plan === "complete" ? "essentials" : "complete";
  const other = MEMBERSHIP_PLAN_INFO[otherId];
  const progress = membershipYearProgress(new Date(m.currentPeriodStart), new Date(m.renewsAt));
  const year = Math.max(
    1,
    Math.round(
      (new Date(m.currentPeriodStart).getTime() - new Date(m.startedAt).getTime()) /
        (365.25 * 86_400_000),
    ) + 1,
  );
  const firstTitle =
    m.plan === "complete"
      ? "Complete Health Kit"
      : `${V2_PANEL_NAME[m.firstPanel ?? "fecal"]} test`;
  const firstInSentence =
    m.plan === "complete" ? "Complete Health Kit" : `${PANEL_WORD[m.firstPanel ?? "fecal"]} test`;
  const month6Name = V2_PANEL_NAME[m.month6Panel];

  return (
    <Page refreshing={detail.isRefetching} onRefresh={() => detail.refetch()}>
      {header}

      {welcome ? (
        <View style={{ marginTop: 24, borderRadius: 28, overflow: "hidden" }}>
          <LinearGradient colors={darkGradient} style={{ padding: 24 }}>
            <PartyPopper size={28} color={v2.lilac} />
            <T
              weight="bold"
              size={22}
              color="#FFFFFF"
              style={{ marginTop: 12, lineHeight: 28 }}
            >{`Welcome to ${info.name}. ${pet.name}'s year starts now.`}</T>
            <T size={14.5} color="rgba(255,255,255,0.8)" style={{ marginTop: 8, lineHeight: 22 }}>
              {`${!firstKit || firstKit.status === "preparing" ? `The ${firstInSentence} ships this week. ` : ""}${m.month6Changeable ? "Pick the month 6 test below any time before it ships." : ""}`.trim()}
            </T>
          </LinearGradient>
        </View>
      ) : null}

      <Display size={44} style={{ marginTop: 28 }}>
        {info.name}
      </Display>
      <T
        size={15}
        color={v2.body}
        style={{ marginTop: 6 }}
      >{`${dollars(info.priceCents)} a year · Renews ${longDate(m.renewsAt)}`}</T>

      <Card style={{ marginTop: 24 }}>
        <View
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}
        >
          <T weight="bold" size={16}>{`Month ${progress.month} of 12`}</T>
          <T size={13.5} color={v2.body}>{`Year ${year}`}</T>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Membership year"
          accessibilityValue={{ min: 1, max: 12, now: progress.month }}
          style={{
            marginTop: 12,
            height: 8,
            borderRadius: 4,
            backgroundColor: "rgba(25,36,43,0.1)",
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${Math.max(4, progress.fraction * 100)}%`,
              height: 8,
              borderRadius: 4,
              backgroundColor: v2.teal,
            }}
          />
        </View>
      </Card>

      <SectionTitle style={{ marginTop: 36 }}>What&apos;s included</SectionTitle>
      <List>
        <Row
          first
          icon={<Done done={firstKit?.status === "done"} />}
          onPress={
            firstKit?.kitCode
              ? () => go(`/kits/${encodeURIComponent(firstKit.kitCode!)}`)
              : undefined
          }
          eyebrow="Month 1"
          title={firstTitle}
          body={kitProgressLine(firstKit)}
        />
        <Row
          icon={<Done done={month6Kit?.status === "done"} />}
          eyebrow="Month 6"
          title={`Follow-up ${month6Name.toLowerCase()} test`}
          body={month6Line(m, month6Kit)}
        />
        <Row
          icon={<Done done={false} />}
          onPress={() => go(`/plan?pet=${pet.id}`)}
          eyebrow="All year"
          title="Action plan and reminders"
          body={`What each result means for ${pet.name}, and a nudge when it's time to test`}
        />
      </List>

      <SectionTitle style={{ marginTop: 36 }}>Your month 6 test</SectionTitle>
      {m.month6Changeable ? (
        <>
          <T
            size={14.5}
            color={v2.body}
            style={{ marginTop: -4, marginBottom: 12, lineHeight: 21 }}
          >
            Pick the area to recheck. You can change it until it ships.
          </T>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Month 6 test"
            style={{ flexDirection: "row", gap: 8 }}
          >
            {CHOICES.map((p) => {
              const on = p === m.month6Panel;
              return (
                <Pressable
                  key={p}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => (on || pick.isPending ? undefined : pick.mutate(p))}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 999,
                    backgroundColor: on ? v2.teal : "#FFFFFF",
                    borderWidth: on ? 0 : 1,
                    borderColor: v2.ringLine,
                  }}
                >
                  <T
                    weight="semibold"
                    size={15}
                    color={on ? "#FFFFFF" : v2.ink}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {V2_PANEL_NAME[p]}
                  </T>
                </Pressable>
              );
            })}
          </View>
          <T
            size={13}
            color={error ? "#BE123C" : v2.body}
            style={{ marginTop: 8, minHeight: 18 }}
            accessibilityLiveRegion="polite"
          >
            {error ?? (pick.isPending ? "Saving…" : "")}
          </T>
        </>
      ) : (
        <Card>
          <T weight="semibold" size={15.5}>{`${month6Name} test`}</T>
          <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 20 }}>
            This year&apos;s month 6 kit is on its way, so the test can&apos;t be changed now.
          </T>
        </Card>
      )}

      <SectionTitle style={{ marginTop: 28 }}>Billing</SectionTitle>
      <T size={14.5} color={v2.body} style={{ marginTop: -4, marginBottom: 12, lineHeight: 21 }}>
        Payment, plan changes and cancelling are handled in your account on petwealth.com.
      </T>
      <List>
        <Row
          first
          external
          icon={<CreditCard size={20} color={v2.teal} />}
          onPress={openAccount}
          title="Manage billing"
          body={`Next charge ${dollars(info.priceCents)} on ${longDate(m.renewsAt)}`}
        />
        <Row
          external
          icon={<Repeat size={20} color={v2.teal} />}
          onPress={openAccount}
          title={`Switch to ${other.name}`}
          body={`${dollars(other.priceCents)} a year · ${PLAN_SUMMARY[otherId]}`}
        />
        <Row
          external
          icon={<XCircle size={20} color={v2.body} />}
          onPress={openAccount}
          title="Cancel membership"
          body="Stop the yearly renewal"
        />
      </List>
    </Page>
  );
}

const Done = ({ done }: { done: boolean }) =>
  done ? (
    <CheckCircle2 size={24} color="#2FA866" accessibilityLabel="Done" />
  ) : (
    <Circle size={24} color="#C9C2B8" />
  );

function List({ children }: { children: ReactNode }) {
  return (
    <View
      style={{ borderRadius: 28, backgroundColor: "#FFFFFF", overflow: "hidden", ...softShadow }}
    >
      {children}
    </View>
  );
}

function Row({
  icon,
  eyebrow,
  title,
  body,
  onPress,
  first,
  external,
}: {
  icon: ReactNode;
  eyebrow?: string;
  title: string;
  body: string;
  onPress?: () => void;
  first?: boolean;
  external?: boolean;
}) {
  const content = (
    <>
      <View style={{ width: 40, alignItems: "center" }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <T weight="semibold" size={15.5}>
          {title}
        </T>
        <T size={13.5} color={v2.body} style={{ lineHeight: 19 }}>
          {body}
        </T>
      </View>
      {onPress ? (
        external ? (
          <ExternalLink size={16} color={v2.body} />
        ) : (
          <ChevronRight size={20} color={v2.body} />
        )
      ) : null}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 16,
    minHeight: 72,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: first ? 0 : 1,
    borderTopColor: "rgba(25,36,43,0.08)",
  };
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole={external ? "link" : "button"}
      accessibilityLabel={`${title}. ${body}${external ? ". Opens petwealth.com" : ""}`}
      onPress={onPress}
      style={({ pressed }) => [
        style,
        { backgroundColor: pressed ? "rgba(248,242,234,0.7)" : "#FFFFFF" },
      ]}
    >
      {content}
    </Pressable>
  );
}
