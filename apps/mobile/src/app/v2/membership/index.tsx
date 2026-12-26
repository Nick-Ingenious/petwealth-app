import { useState } from "react";
import { Pressable, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Package, RotateCcw, type LucideIcon } from "lucide-react-native";
import { MEMBERSHIP_PLAN_INFO, aKit, dollars, longDate, monthYear, productBlurb, productName, type MembershipPlan, type Panel } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Home, type V2MembershipOffer } from "@/lib/api";
import { openCheckout } from "@/lib/store";
import { Avatar, Back, Card, Display, Eyebrow, NextPill, Page, PageLoading, SectionTitle, go, softShadow, v2 } from "@/components/v2/ui";

const FIRST_KITS: { panel: Panel; label: string }[] = [
  { panel: "fecal", label: "Fecal" },
  { panel: "oral", label: "Oral" },
  { panel: "respiratory", label: "Respiratory" },
];

/** Join a membership for one pet: Complete or Essentials (with the first kit), then store checkout. */
export default function V2MembershipScreen() {
  const api = useApi();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ pet?: string; plan?: string }>();
  const home = useQuery({ queryKey: keys.v2Home, queryFn: () => api.get<V2Home>("v2/home") });
  const petId = params.pet ?? home.data?.pets[0]?.id;
  const offer = useQuery({
    queryKey: keys.v2Membership(petId ?? ""),
    queryFn: () => api.get<V2MembershipOffer>(`v2/membership/${encodeURIComponent(petId!)}`),
    enabled: Boolean(petId),
  });
  const planId: MembershipPlan = params.plan === "essentials" ? "essentials" : "complete";
  const [pick, setPick] = useState<Panel | null>(null);
  const [opening, setOpening] = useState(false);

  if (home.isPending) return <PageLoading />;
  if (home.isError) return <LoadError message={errorMessage(home.error)} onRetry={() => home.refetch()} />;
  if (!petId) return <Redirect href="/pets/new" />;
  if (offer.isPending) return <PageLoading />;
  if (offer.isError) return <LoadError message={errorMessage(offer.error)} onRetry={() => offer.refetch()} />;

  const { pet, current } = offer.data;
  const listed = home.data.pets.find((p) => p.id === pet.id);
  const info = MEMBERSHIP_PLAN_INFO[planId];
  const checkout = offer.data[planId];
  const url = checkout ? (planId === "complete" ? checkout.checkoutUrls.complete : pick ? checkout.checkoutUrls[pick] : undefined) : undefined;

  const steps: { Icon: LucideIcon; when: string; title: string; body: string }[] = [
    ...(planId === "complete"
      ? [
          { Icon: Package, when: "Now", title: "Complete Health Kit", body: "Fecal, oral and respiratory testing in one box." },
          { Icon: RotateCcw, when: "Month 6", title: "A follow-up test", body: "Fecal unless you pick oral or respiratory. Sent automatically, so you can see what's changed." },
        ]
      : [
          { Icon: Package, when: "Now", title: "The kit you choose", body: "Fecal, oral or respiratory." },
          { Icon: RotateCcw, when: "Month 6", title: "A follow-up test", body: "The same test again, or pick another. Sent automatically, so you can see what's changed." },
        ]),
    { Icon: CalendarCheck, when: "All year", title: "An action plan and reminders", body: `What each result means for ${pet.name}, and a nudge when it's time to test.` },
  ];

  const join = async () => {
    if (!url) return;
    setOpening(true);
    try {
      await openCheckout(api, url);
    } finally {
      setOpening(false);
      // The order reaches us by webhook a moment after checkout: refresh what shows membership.
      void qc.invalidateQueries({ queryKey: ["v2", "memberships"] });
    }
  };

  // Always in view, so joining never takes a scroll. The renewal terms stay next to the button.
  const buyBar =
    current || !checkout ? undefined : (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !url, busy: opening }}
          disabled={!url || opening}
          onPress={() => void join()}
          style={({ pressed }) => ({ minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: url ? v2.teal : "rgba(14,70,85,0.4)", paddingHorizontal: 24, opacity: pressed || opening ? 0.85 : 1 })}
        >
          <T weight="semibold" size={17} color="#FFFFFF" style={{ textAlign: "center" }}>
            {planId === "essentials" && !pick ? "Choose the first kit to continue" : `Join ${info.name} for ${dollars(info.priceCents)} a year`}
          </T>
        </Pressable>
        <T size={12.5} color={v2.body} style={{ marginTop: 8, textAlign: "center", lineHeight: 17 }}>
          {`Renews every year at ${dollars(info.priceCents)} until you cancel. You'll check out securely on petwealth.com.`}
        </T>
      </>
    );

  return (
    <Page footer={buyBar} refreshing={offer.isRefetching} onRefresh={() => offer.refetch()}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Back to={`?pet=${pet.id}`} />
        {listed ? <Avatar pet={listed} size={44} /> : null}
        <Eyebrow style={{ flex: 1 }}>{`Membership for ${pet.name}`}</Eyebrow>
      </View>

      <Display size={32} style={{ marginTop: 16 }}>
        {`Stay ahead of ${pet.name}'s health, all year.`}
      </Display>
      <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 21 }}>
        Two tests a year, six months apart, so you can spot a change early.
      </T>

      {current ? (
        <Card style={{ marginTop: 24 }}>
          <Eyebrow>{`${MEMBERSHIP_PLAN_INFO[current.plan].name} member`}</Eyebrow>
          <T weight="bold" size={22} style={{ marginTop: 8, lineHeight: 28 }}>
            {`${pet.name} is already a member`}
          </T>
          <T size={14.5} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
            {`${current.month6Sent ? `The month 6 ${current.month6Panel} kit is on its way.` : `Next up: ${aKit(current.month6Panel)} in ${monthYear(current.month6At)}.`} Renews ${longDate(current.renewsAt)}.`}
          </T>
          <View style={{ marginTop: 20 }}>
            <NextPill onPress={() => go(`/membership/manage?pet=${pet.id}`)}>Manage membership</NextPill>
          </View>
        </Card>
      ) : (
        <>
          {/* Plan toggle */}
          <View accessibilityRole="tablist" style={{ marginTop: 16, flexDirection: "row", gap: 4, borderRadius: 999, backgroundColor: "#FFFFFF", padding: 4, ...softShadow }}>
            {(["complete", "essentials"] as const).map((id) => {
              const on = id === planId;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    setPick(null);
                    router.setParams({ plan: id });
                  }}
                  style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: on ? v2.teal : "transparent" }}
                >
                  <T weight="semibold" size={15} color={on ? "#FFFFFF" : v2.ink}>
                    {MEMBERSHIP_PLAN_INFO[id].name}
                  </T>
                </Pressable>
              );
            })}
          </View>

          <Card style={{ marginTop: 12, paddingVertical: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Eyebrow style={{ flex: 1 }}>{info.name}</Eyebrow>
              <View style={{ borderRadius: 999, backgroundColor: "rgba(202,179,255,0.45)", paddingHorizontal: 12, paddingVertical: 4 }}>
                <T weight="bold" size={13}>{`Save ${dollars(info.saveCents)}`}</T>
              </View>
            </View>
            <View style={{ marginTop: 4, flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8 }}>
              <T weight="bold" size={36} style={{ lineHeight: 42, letterSpacing: -1.1 }}>
                {dollars(info.priceCents)}
              </T>
              <T size={15} color={v2.body}>
                per pet, per year
              </T>
            </View>
            <T size={14} color={v2.body} style={{ marginTop: 4 }}>
              The same tests bought one at a time:{" "}
              <T size={14} color={v2.body} style={{ textDecorationLine: "line-through" }}>
                {dollars(info.oneOffCents)}
              </T>
            </T>
          </Card>

          {!checkout ? (
            <Card style={{ marginTop: 12 }}>
              <T weight="bold" size={16}>{`${info.name} isn't available to join right now`}</T>
              <T size={14} color={v2.body} style={{ marginTop: 4, lineHeight: 20 }}>
                Please try again soon, or write to us at support@petwealth.com.
              </T>
            </Card>
          ) : planId === "essentials" ? (
            <View style={{ marginTop: 20 }}>
              <T weight="bold" size={17} accessibilityRole="header">
                Choose the first kit
              </T>
              <View accessibilityRole="radiogroup" style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
                {FIRST_KITS.map(({ panel, label }) => {
                  const on = pick === panel;
                  return (
                    <Pressable
                      key={panel}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={productName(pet.species, panel)}
                      onPress={() => setPick(panel)}
                      style={{ flexGrow: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 999, paddingHorizontal: 12, borderWidth: 1, borderColor: on ? v2.teal : "rgba(25,36,43,0.15)", backgroundColor: on ? v2.teal : "#FFFFFF" }}
                    >
                      <T weight="semibold" size={15} color={on ? "#FFFFFF" : v2.ink}>
                        {label}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              <T size={14} color={v2.body} style={{ marginTop: 8, lineHeight: 20 }}>
                {pick ? productBlurb(pet.species, pick) : "The same test comes again at month 6, so you can see what's changed."}
              </T>
            </View>
          ) : null}
        </>
      )}

      <SectionTitle style={{ marginTop: 28 }}>{`Your year with ${pet.name}`}</SectionTitle>
      <View style={{ gap: 12 }}>
        {steps.map(({ Icon, when, title, body }) => (
          <View key={when} style={{ flexDirection: "row", gap: 16, borderRadius: 24, backgroundColor: "#FFFFFF", padding: 16, ...softShadow }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: v2.teal, alignItems: "center", justifyContent: "center" }}>
              <Icon size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Eyebrow>{when}</Eyebrow>
              <T weight="bold" size={16}>
                {title}
              </T>
              <T size={14} color={v2.body} style={{ lineHeight: 20 }}>
                {body}
              </T>
            </View>
          </View>
        ))}
      </View>

      {current ? null : (
        <T size={12.5} color={v2.body} style={{ marginTop: 24, lineHeight: 19 }}>
          {`Renews every year at ${dollars(info.priceCents)} until you cancel. Manage or cancel any time from your account on petwealth.com. Free shipping, with a prepaid return label in every kit.`}
        </T>
      )}
    </Page>
  );
}
