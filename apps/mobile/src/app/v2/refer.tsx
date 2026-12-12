import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { Check, Copy, MessageSquare } from "lucide-react-native";
import { T } from "@/components/ui";
import { REFERRAL, petById } from "@/components/v2/data";
import { Avatar, Back, Button, DarkCard, Display, Eyebrow, MockGate, MockNote, Page, softShadow, v2 } from "@/components/v2/ui";

const STATUS_COLOR: Record<string, string> = { "Reward earned": "#1E7A48", Joined: v2.teal, "Invite sent": v2.body };

function Reward({ who, what }: { who: string; what: string }) {
  return (
    <View style={{ flex: 1, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.06)", padding: 16 }}>
      <Eyebrow light style={{ fontSize: 11.5 }}>
        {who}
      </Eyebrow>
      <T weight="bold" size={26} color={v2.lilac} style={{ marginTop: 6, lineHeight: 32 }}>
        20% off
      </T>
      <T size={13.5} color={v2.white80} style={{ marginTop: 2 }}>
        {what}
      </T>
    </View>
  );
}

export default function V2Refer() {
  const [copied, setCopied] = useState(false);
  const text = `I use Petwealth for at-home health tests for my pets. Here's 20% off your first order: https://${REFERRAL.link}`;

  return (
    <MockGate>
      <Page>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: 72 }}>
          <Back to="/profile" />
          <Avatar pet={petById("kaia")} size={44} />
        </View>
        <Display size={44} style={{ marginTop: 20 }}>
          {"Give 20%,\nget 20%"}
        </Display>

        <DarkCard style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Reward who="Your friend" what="on their first order" />
            <Reward who="You" what="on your next order" />
          </View>
          <T size={14.5} color={v2.white80} style={{ marginTop: 14, lineHeight: 22 }}>
            Share your link. When their order ships, your 20% is ready to use.
          </T>
        </DarkCard>

        {/* Link + copy */}
        <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, backgroundColor: "#FFFFFF", paddingLeft: 20, paddingRight: 6, paddingVertical: 6, ...softShadow }}>
          <T weight="semibold" size={15} numberOfLines={1} style={{ flex: 1 }}>
            {REFERRAL.link}
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copied ? "Copied" : "Copy link"}
            onPress={() => setCopied(true)}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: copied ? "rgba(47,168,102,0.15)" : "rgba(14,70,85,0.08)", paddingHorizontal: 14, paddingVertical: 10 }}
          >
            {copied ? <Check size={16} color="#1E7A48" /> : <Copy size={16} color={v2.teal} />}
            <T weight="semibold" size={14} color={copied ? "#1E7A48" : v2.teal} style={{ lineHeight: 18 }}>
              {copied ? "Copied" : "Copy"}
            </T>
          </Pressable>
        </View>

        <Button style={{ marginTop: 16 }} icon={(c) => <MessageSquare size={20} color={c} />} onPress={() => Share.share({ message: text })}>
          Text a friend my link
        </Button>

        <Eyebrow color="#5B3FA8" style={{ marginTop: 32 }}>
          Friends
        </Eyebrow>
        <View style={{ marginTop: 8 }}>
          {REFERRAL.friends.map((f, i) => (
            <View key={f.name} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: "rgba(91,63,168,0.12)" }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#EFE7FF", alignItems: "center", justifyContent: "center" }}>
                <T weight="bold" size={16}>
                  {f.name[0]}
                </T>
              </View>
              <T weight="semibold" size={17} style={{ flex: 1 }}>
                {f.name}
              </T>
              <T weight="semibold" size={14.5} color={STATUS_COLOR[f.status] ?? v2.body}>
                {f.status}
              </T>
            </View>
          ))}
        </View>

        <T size={13} color={v2.body} style={{ marginTop: 16, lineHeight: 20 }}>
          {`Your friend gets 20% off their first order with code ${REFERRAL.code}. Once their order ships, 20% off your next order is yours.`}
        </T>

        <MockNote>Mockup: Copy doesn't touch your clipboard, and the share sheet shows sample text. Friends are sample data.</MockNote>
      </Page>
    </MockGate>
  );
}
