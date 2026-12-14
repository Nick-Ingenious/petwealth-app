import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { T } from "@/components/ui";
import { logsFor, petById } from "@/components/v2/data";
import { LogChips } from "@/components/v2/log-form";
import { Back, Card, Display, Eyebrow, HealthLogList, MockGate, MockNote, Page, v2 } from "@/components/v2/ui";

/** Everything logged for a pet (?pet=, default Mochi), newest first. Opened from Log on Home. */
export default function V2HealthLog() {
  const params = useLocalSearchParams<{ pet?: string }>();
  const pet = petById(params.pet);
  const entries = logsFor(pet.id);

  return (
    <MockGate>
      <Page>
        <Back to={pet.id === "kaia" ? "/" : `/?pet=${pet.id}`} />
        <Eyebrow style={{ marginTop: 24 }}>{pet.name}</Eyebrow>
        <Display size={40} style={{ marginTop: 6 }}>
          Health log
        </Display>
        <T size={15} color={v2.body} style={{ marginTop: 8, lineHeight: 22 }}>
          {`Everything you've logged for ${pet.name}, newest first. Entries also show on the test results they relate to, and go to ${pet.pron} vet with those results.`}
        </T>

        <Card style={{ marginTop: 24 }}>
          <T weight="bold" size={17}>
            Log something new
          </T>
          <View style={{ marginTop: 12 }}>
            <LogChips pet={pet} brush={false} />
          </View>
        </Card>

        {entries.length ? (
          <HealthLogList entries={entries} style={{ marginTop: 24 }} />
        ) : (
          <View style={{ marginTop: 24, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(25,36,43,0.2)", padding: 20 }}>
            <T size={14.5} color={v2.body}>
              {`Nothing logged yet. When something seems off, log it here so you and ${pet.pron} vet can spot patterns.`}
            </T>
          </View>
        )}
        <MockNote>{"Mockup: these are sample entries. Logs saved from the forms aren't stored. Brushing counts toward the streak on Plan."}</MockNote>
      </Page>
    </MockGate>
  );
}
