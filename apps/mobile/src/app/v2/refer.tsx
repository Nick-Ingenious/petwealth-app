import type { ReactNode } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { Gift, Share as ShareIcon } from "lucide-react-native";
import { REFERRAL_FRIEND_PERCENT, REFERRAL_HEADLINE, REFERRAL_HOW_IT_WORKS, REFERRAL_REWARD_CENTS, dollars } from "@petwealth/domain";
import { LoadError, T } from "@/components/ui";
import { errorMessage, keys, useApi, type V2Referral } from "@/lib/api";
import { usePullRefresh } from "@/lib/pull-refresh";
import { Back, Display, Eyebrow, Page, PageLoading, SectionTitle, darkGradient, softShadow, v2 } from "@/components/v2/ui";

/**
 * v2 Refer a friend: the customer's code, sharing it, the friends who used it and the $20 codes
 * they earned. Mirrors the portal's /v2/refer (GET v2/refer). Sharing goes through the share sheet,
 * which also has Copy.
 */

const STATUS_COLOR: Record<V2Referral["friends"][number]["status"], string> = { rewarded: "#1E7A48", earned: v2.teal, joined: v2.body };

function Reward({ who, amount, what }: { who: string; amount: string; what: string }) {
  return (
    <View style={{ flex: 1, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.06)", padding: 16 }}>
      <Eyebrow light style={{ fontSize: 11.5 }}>
        {who}
      </Eyebrow>
      <T weight="bold" size={26} color={v2.lilac} style={{ marginTop: 6, lineHeight: 32 }}>
        {amount}
      </T>
      <T size={13.5} color="rgba(255,255,255,0.8)" style={{ marginTop: 2 }}>
        {what}
      </T>
    </View>
  );
}

function List({ children }: { children: ReactNode }) {
  return <View style={{ borderRadius: 28, backgroundColor: "#FFFFFF", overflow: "hidden", ...softShadow }}>{children}</View>;
}

export default function V2Refer() {
  const api = useApi();
  const screen = useQuery({ queryKey: keys.v2Refer, queryFn: () => api.get<V2Referral>("v2/refer") });
  const pull = usePullRefresh(() => screen.refetch());

  if (screen.isPending) return <PageLoading />;
  if (screen.isError) return <LoadError message={errorMessage(screen.error)} onRetry={() => screen.refetch()} />;
  const r = screen.data;
  const share = () => void Share.share({ message: r.shareMessage });

  return (
    <Page refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <Back to="/account" />
      <Display size={44} style={{ marginTop: 20 }}>
        {REFERRAL_HEADLINE.replace(", ", ",\n")}
      </Display>

      <View style={{ marginTop: 20, borderRadius: 28, overflow: "hidden", padding: 20 }}>
        <LinearGradient colors={darkGradient} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Reward who="Your friend" amount={`${REFERRAL_FRIEND_PERCENT}% off`} what="their first order" />
          <Reward who="You" amount={`${dollars(REFERRAL_REWARD_CENTS)} off`} what="your next order" />
        </View>
        <T size={14.5} color="rgba(255,255,255,0.8)" style={{ marginTop: 14, lineHeight: 22 }}>
          Share your code. When their order ships, your {dollars(REFERRAL_REWARD_CENTS)} code is ready to use.
        </T>
      </View>

      {/* The code, and Share */}
      <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, backgroundColor: "#FFFFFF", paddingLeft: 22, paddingRight: 6, paddingVertical: 6, ...softShadow }}>
        <View style={{ flex: 1 }}>
          <T size={11.5} color={v2.body} weight="semibold" style={{ letterSpacing: 1 }}>
            YOUR CODE
          </T>
          <T weight="bold" size={19} selectable accessibilityLabel={`Your code, ${r.code.split("").join(" ")}`} style={{ letterSpacing: 1 }}>
            {r.code}
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share my code"
          disabled={!r.ready}
          onPress={share}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: "rgba(14,70,85,0.08)", paddingHorizontal: 16, paddingVertical: 12, opacity: !r.ready ? 0.4 : pressed ? 0.7 : 1 })}
        >
          <ShareIcon size={16} color={v2.teal} />
          <T weight="semibold" size={14} color={v2.teal} style={{ lineHeight: 18 }}>
            Share
          </T>
        </Pressable>
      </View>
      {r.ready ? (
        <Pressable
          accessibilityRole="button"
          onPress={share}
          style={({ pressed }) => ({ marginTop: 16, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: v2.teal, opacity: pressed ? 0.85 : 1 })}
        >
          <T weight="semibold" size={16} color="#FFFFFF">
            Text a friend my code
          </T>
        </Pressable>
      ) : (
        <T size={13.5} color={v2.body} style={{ marginTop: 12, lineHeight: 20 }}>
          Your code is almost ready. Pull down to check again in a minute.
        </T>
      )}

      {r.rewards.length ? (
        <View style={{ marginTop: 32 }}>
          <SectionTitle>Your rewards</SectionTitle>
          <List>
            {r.rewards.map((w, i) => (
              <View key={w.code} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
                <Gift size={20} color={v2.teal} />
                <View style={{ flex: 1 }}>
                  <T weight="bold" size={16} selectable style={{ letterSpacing: 1 }}>
                    {w.code}
                  </T>
                  <T size={13} color={v2.body} style={{ marginTop: 2 }}>
                    {dollars(w.amountCents)} off one order. Use it at checkout.
                  </T>
                </View>
              </View>
            ))}
          </List>
        </View>
      ) : null}

      <View style={{ marginTop: 32 }}>
        <SectionTitle>Friends</SectionTitle>
        {r.friends.length ? (
          <List>
            {r.friends.map((f, i) => (
              <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: v2.line }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.lilacSoft, alignItems: "center", justifyContent: "center" }}>
                  <T weight="bold" size={15}>
                    {f.name[0]}
                  </T>
                </View>
                <T weight="semibold" size={16} style={{ flex: 1 }}>
                  {f.name}
                </T>
                <T weight="semibold" size={14} color={STATUS_COLOR[f.status]}>
                  {f.statusLabel}
                </T>
              </View>
            ))}
          </List>
        ) : (
          <T size={14} color={v2.body} style={{ lineHeight: 21 }}>
            No one has used your code yet. Friends show up here once they order.
          </T>
        )}
      </View>

      <T size={13} color={v2.body} style={{ marginTop: 20, lineHeight: 20 }}>
        {`${REFERRAL_HOW_IT_WORKS} New customers only, one code per order.`}
      </T>
    </Page>
  );
}
