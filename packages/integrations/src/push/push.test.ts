import { describe, expect, it } from "vitest";
import { ExpoPushSender, PushError, getPushSender, isExpoPushToken } from "./index";

const fakeFetch = (status: number, json: unknown) => (async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;

describe("push", () => {
  it("recognises Expo push tokens", () => {
    expect(isExpoPushToken("ExponentPushToken[abc123]")).toBe(true);
    expect(isExpoPushToken("ExpoPushToken[abc123]")).toBe(true);
    expect(isExpoPushToken("abc123")).toBe(false);
    expect(isExpoPushToken(undefined)).toBe(false);
  });

  it("maps Expo tickets to devices and flags uninstalled apps", async () => {
    const sender = new ExpoPushSender(undefined, fakeFetch(200, { data: [{ status: "ok", id: "t1" }, { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } }] }));
    const tickets = await sender.send({ to: ["ExponentPushToken[a]", "ExponentPushToken[b]"], title: "T", body: "B" });
    expect(tickets).toEqual([
      { token: "ExponentPushToken[a]", ok: true, id: "t1" },
      { token: "ExponentPushToken[b]", ok: false, unregistered: true, error: "gone" },
    ]);
  });

  it("retries outages but not bad requests", async () => {
    await expect(new ExpoPushSender(undefined, fakeFetch(503, {})).send({ to: ["ExponentPushToken[a]"], title: "T", body: "B" })).rejects.toMatchObject({ retryable: true });
    const bad = new ExpoPushSender(undefined, fakeFetch(400, {})).send({ to: ["ExponentPushToken[a]"], title: "T", body: "B" });
    await expect(bad).rejects.toBeInstanceOf(PushError);
    await expect(bad).rejects.toMatchObject({ retryable: false });
  });

  it("only notifies real phones from production", () => {
    expect(getPushSender({}).name).toBe("test");
    expect(getPushSender({ VERCEL_ENV: "preview" }).name).toBe("test");
    expect(getPushSender({ VERCEL_ENV: "production" }).name).toBe("expo");
  });
});
