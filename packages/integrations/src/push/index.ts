/**
 * Push notifications to the Petwealth mobile app, through Expo's push service
 * (which forwards to Apple and Google). No account setup is needed to send;
 * EXPO_ACCESS_TOKEN is only required if "enhanced push security" is turned on
 * for the Expo project.
 */
import { randomUUID } from "node:crypto";

export type PushMessage = {
  /** Expo push tokens ("ExponentPushToken[...]") for every device of one customer. */
  to: string[];
  title: string;
  body: string;
  /** Read by the app when the notification is tapped, e.g. { path: "/kits/FRES-001-937" }. */
  data?: Record<string, string>;
};

/** Per device: delivered to Expo, or why not. `unregistered` tokens should be forgotten. */
export type PushTicket = { token: string; ok: true; id: string } | { token: string; ok: false; unregistered: boolean; error: string };

export interface PushSender {
  readonly name: "expo" | "test";
  send(message: PushMessage): Promise<PushTicket[]>;
}

/** A provider error for the whole request. `retryable` when nothing was sent (outage, rate limit, network). */
export class PushError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "PushError";
  }
}

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export const isExpoPushToken = (t: unknown): t is string => typeof t === "string" && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(t);

type ExpoTicket = { status: "ok"; id: string } | { status: "error"; message: string; details?: { error?: string } };

export class ExpoPushSender implements PushSender {
  readonly name = "expo" as const;
  constructor(
    private readonly accessToken?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: PushMessage): Promise<PushTicket[]> {
    if (!message.to.length) return [];
    const body = message.to.map((to) => ({ to, title: message.title, body: message.body, data: message.data ?? {}, sound: "default", priority: "high" }));
    let res: Response;
    try {
      res = await this.fetchImpl(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      throw new PushError(`Expo push unreachable: ${e instanceof Error ? e.message : String(e)}`, true);
    }
    if (!res.ok) throw new PushError(`Expo push returned ${res.status}`, res.status === 429 || res.status >= 500);
    const json = (await res.json().catch(() => null)) as { data?: ExpoTicket[] } | null;
    const tickets = json?.data ?? [];
    return message.to.map((token, i): PushTicket => {
      const t = tickets[i];
      if (t?.status === "ok") return { token, ok: true, id: t.id };
      const code = t?.status === "error" ? t.details?.error : undefined;
      return { token, ok: false, unregistered: code === "DeviceNotRegistered", error: t?.status === "error" ? t.message : "No ticket returned" };
    });
  }
}

/** Records pushes instead of sending them (tests, local development, previews). */
export class TestPushSender implements PushSender {
  readonly name = "test" as const;
  readonly sent: PushMessage[] = [];
  constructor(private readonly log = false) {}
  async send(message: PushMessage): Promise<PushTicket[]> {
    this.sent.push(message);
    if (this.log) console.info(`[push:test] would notify ${message.to.length} device(s): ${message.title}`);
    return message.to.map((token) => ({ token, ok: true, id: `test_${randomUUID()}` }));
  }
}

/**
 * The push sender for this environment: Expo on Vercel production (or when
 * PUSH_SEND=1 locally), otherwise the TestPushSender, so previews and local
 * runs never notify real phones.
 */
export function getPushSender(env: Record<string, string | undefined> = process.env): PushSender {
  if (env.VERCEL_ENV === "production" || env.PUSH_SEND === "1") return new ExpoPushSender(env.EXPO_ACCESS_TOKEN?.trim() || undefined);
  return new TestPushSender(true);
}
