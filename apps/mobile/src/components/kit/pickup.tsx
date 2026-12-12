import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Truck } from "lucide-react-native";
import { formatPickupDate, formatPickupTime } from "@petwealth/domain";
import { Button, Field, Loading, T } from "@/components/ui";
import { errorMessage, keys, useApi, type Kit, type PickupDays } from "@/lib/api";
import { colors } from "@/lib/theme";

type Day = PickupDays["days"][number];
type Booked = NonNullable<NonNullable<Kit["mailer"]>["pickup"]>;

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** FedEx needs at least an hour between ready and latest. */
const latestFor = (day: Day, ready: string) => day.latestTimes.filter((t) => minutes(t) >= minutes(ready) + 60);

const card = { borderRadius: 24, borderWidth: 1, borderColor: colors.zinc200, backgroundColor: colors.paper, padding: 18 } as const;

function useRefreshKit(code: string) {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.kit(code) }), qc.invalidateQueries({ queryKey: keys.home })]);
}

/** A row of choices that scrolls sideways (days, times). */
function Chips({ label, options, value, onChange, format }: { label: string; options: string[]; value: string; onChange: (v: string) => void; format: (v: string) => string }) {
  return (
    <View style={{ gap: 8 }}>
      <T weight="semibold" size={16}>
        {label}
      </T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {options.map((o) => {
          const on = o === value;
          return (
            <Pressable
              key={o}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o)}
              style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: on ? colors.ink : colors.zinc200, backgroundColor: on ? colors.ink : colors.paper, justifyContent: "center" }}
            >
              <T weight="medium" size={15} color={on ? "#FFFFFF" : colors.ink}>
                {format(o)}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** "Schedule a free FedEx pickup": a driver collects the sealed mailer from the customer's door. */
export function SchedulePickup({ code, mailerId, hasQrCode }: { code: string; mailerId: string; hasQrCode: boolean }) {
  const api = useApi();
  const router = useRouter();
  const refresh = useRefreshKit(code);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [ready, setReady] = useState("");
  const [latest, setLatest] = useState("");
  const [note, setNote] = useState("");

  const options = useQuery({ queryKey: ["pickup-days", mailerId], queryFn: () => api.get<PickupDays>(`mailers/${mailerId}/pickup-days`), enabled: open, staleTime: 5 * 60_000 });
  const days = options.data?.days ?? [];
  const day = days.find((d) => d.date === date) ?? days[0];
  const readyValue = day && day.readyTimes.includes(ready) ? ready : (day?.defaultReadyTime && day.readyTimes.includes(day.defaultReadyTime) ? day.defaultReadyTime : day?.readyTimes[0]) ?? "";
  const latestOptions = day && readyValue ? latestFor(day, readyValue) : [];
  const latestValue = latestOptions.includes(latest) ? latest : (day?.defaultLatestTime && latestOptions.includes(day.defaultLatestTime) ? day.defaultLatestTime : latestOptions.at(-1)) ?? "";

  const book = useMutation({
    mutationFn: () => api.post(`mailers/${mailerId}/pickup`, { date: day?.date, readyTime: readyValue, latestTime: latestValue, instructions: note }),
    onSuccess: refresh,
  });

  return (
    <View style={card}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Truck size={22} color={colors.violet} style={{ marginTop: 3 }} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" size={19}>
            Schedule a free FedEx pickup
          </T>
          <T size={16} color={colors.zinc600} style={{ marginTop: 4 }}>
            A FedEx driver collects your sealed mailer from your door, so you don&apos;t have to go anywhere.
          </T>
        </View>
      </View>

      {!open ? (
        <Button title="Choose a pickup time" variant="lilac" onPress={() => setOpen(true)} style={{ marginTop: 16 }} />
      ) : options.isPending ? (
        <View style={{ marginTop: 16 }}>
          <Loading />
        </View>
      ) : options.error ? (
        <T size={15} color={colors.danger} style={{ marginTop: 16 }} accessibilityRole="alert">
          {errorMessage(options.error)}
        </T>
      ) : (
        <View style={{ marginTop: 18, gap: 18 }}>
          <View style={{ borderRadius: 16, backgroundColor: colors.zinc100, padding: 14 }}>
            <T size={15} color={colors.zinc500}>
              FedEx will come to
            </T>
            <T weight="medium" size={16} color={colors.zinc800} style={{ marginTop: 2 }}>
              {options.data.address}
            </T>
            <T weight="semibold" size={14} style={{ marginTop: 6, textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => router.push("/my-information")}>
              Change address
            </T>
          </View>

          {!options.data.phone ? (
            <T size={16} color={colors.zinc700} accessibilityRole="alert">
              FedEx needs a phone number to book a pickup.{" "}
              <T weight="semibold" size={16} style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => router.push("/my-information")}>
                Add your phone number
              </T>{" "}
              and come back to this screen.
            </T>
          ) : !day ? (
            <T size={16} color={colors.zinc700} accessibilityRole="alert">
              FedEx has no pickup times for your address right now. You can drop your mailer off at a FedEx location instead.
            </T>
          ) : (
            <>
              <Chips label="Day" options={days.map((d) => d.date)} value={day.date} onChange={setDate} format={(d) => formatPickupDate(d, { short: true })} />
              <Chips label="Ready from" options={day.readyTimes.filter((t) => latestFor(day, t).length)} value={readyValue} onChange={setReady} format={formatPickupTime} />
              <Chips label="Available until" options={latestOptions} value={latestValue} onChange={setLatest} format={formatPickupTime} />
              <Field label="Note for the driver (optional)" value={note} onChangeText={setNote} maxLength={40} placeholder="For example: front porch" />
              {hasQrCode ? (
                <View style={{ borderRadius: 16, backgroundColor: colors.sun50, padding: 14 }}>
                  <T size={16} color={colors.zinc700}>
                    <T weight="semibold" size={16} color={colors.zinc800}>
                      You&apos;ll need a printer.
                    </T>{" "}
                    Drivers can&apos;t scan QR codes, so we&apos;ll swap yours for a prepaid label to print and attach to your mailer.
                  </T>
                </View>
              ) : null}
              <Button
                title={book.isPending ? "Booking your pickup…" : "Book free pickup"}
                loading={book.isPending}
                disabled={!readyValue || !latestValue}
                onPress={() => book.mutate()}
              />
              {book.error ? (
                <T size={14} color={colors.danger} accessibilityRole="alert">
                  {errorMessage(book.error)}
                </T>
              ) : null}
            </>
          )}
          <T weight="semibold" size={16} color={colors.zinc600} style={{ textAlign: "center", textDecorationLine: "underline" }} accessibilityRole="button" onPress={() => setOpen(false)}>
            I&apos;ll drop it off myself
          </T>
        </View>
      )}
    </View>
  );
}

/** The booked pickup: when, the confirmation number, and what to do before the driver comes. */
export function PickupBooked({ code, mailerId, pickup }: { code: string; mailerId: string; pickup: Booked }) {
  const api = useApi();
  const refresh = useRefreshKit(code);
  const cancel = useMutation({ mutationFn: () => api.post(`mailers/${mailerId}/pickup/cancel`), onSuccess: refresh });
  const confirm = () =>
    Alert.alert("Cancel your FedEx pickup?", "Your printed label still works if you drop the mailer off instead.", [
      { text: "Keep pickup", style: "cancel" },
      { text: "Cancel pickup", style: "destructive", onPress: () => cancel.mutate() },
    ]);
  return (
    <View style={card}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <CalendarCheck size={22} color={colors.success} style={{ marginTop: 3 }} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" size={19}>
            FedEx pickup booked
          </T>
          <T size={17} color={colors.zinc800} style={{ marginTop: 4 }}>
            {formatPickupDate(pickup.date)}, between {formatPickupTime(pickup.readyTime)} and {formatPickupTime(pickup.latestTime)}
          </T>
          <T size={15} color={colors.zinc500} style={{ marginTop: 4 }}>
            Confirmation number {pickup.confirmationCode}
            {pickup.instructions ? ` · Note: ${pickup.instructions}` : ""}
          </T>
        </View>
      </View>
      <View style={{ marginTop: 14, gap: 4 }}>
        <T size={16} color={colors.zinc700}>
          1. Print your label below and attach it to your sealed mailer.
        </T>
        <T size={16} color={colors.zinc700}>
          2. Leave the mailer at your door by {formatPickupTime(pickup.readyTime)}, or hand it to the driver.
        </T>
      </View>
      <Button title={cancel.isPending ? "Cancelling…" : "Cancel pickup"} variant="outline" size="md" loading={cancel.isPending} onPress={confirm} style={{ marginTop: 16, minHeight: 48 }} />
      {cancel.error ? (
        <T size={14} color={colors.danger} style={{ marginTop: 8 }} accessibilityRole="alert">
          {errorMessage(cancel.error)}
        </T>
      ) : null}
    </View>
  );
}
