import { describe, expect, it } from "vitest";
import {
  CLOSABLE_STATUSES,
  KIT_CLOSE_REASONS,
  KIT_CLOSE_REASON_META,
  KIT_STATUSES,
  OPEN_STATUSES,
  PIPELINE_STATUSES,
  KitTransitionError,
  allowedNextStatuses,
  assertKitTransition,
  canCompleteKit,
  canTransitionKit,
  notificationForStatus,
  type KitStatus,
} from "./kit-lifecycle";

describe("kit lifecycle", () => {
  it("defines transitions for every status", () => {
    for (const s of KIT_STATUSES) expect(allowedNextStatuses(s)).toBeDefined();
  });

  it("only transitions to known statuses and never to itself", () => {
    for (const from of KIT_STATUSES) {
      for (const to of allowedNextStatuses(from)) {
        expect(KIT_STATUSES).toContain(to);
        expect(to).not.toBe(from);
      }
    }
  });

  it("walks the happy path end to end", () => {
    const path: KitStatus[] = [
      "ordered",
      "label_created",
      "shipped",
      "delivered",
      "activated",
      "assigned",
      "sample_collected",
      "in_transit",
      "received_at_lab",
      "processing",
      "completed",
    ];
    for (let i = 1; i < path.length; i++) {
      expect(() => assertKitTransition(path[i - 1]!, path[i]!)).not.toThrow();
    }
  });

  it("lets the lab receive a kit from any post-shipment state", () => {
    for (const from of ["shipped", "delivered", "activated", "assigned", "sample_collected", "in_transit"] as const) {
      expect(canTransitionKit(from, "received_at_lab")).toBe(true);
    }
  });

  it("blocks skipping the lab and re-receiving", () => {
    expect(canTransitionKit("ordered", "completed")).toBe(false);
    expect(canTransitionKit("in_transit", "completed")).toBe(false);
    expect(() => assertKitTransition("received_at_lab", "received_at_lab")).toThrow(/already/);
    expect(() => assertKitTransition("completed", "received_at_lab")).toThrow(KitTransitionError);
  });

  it("lets staff close out a kit from every open status", () => {
    for (const from of ["ordered", "shipped", "activated", "assigned", "sample_collected", "in_transit", "received_at_lab", "processing", "rerun"] as const) {
      expect(canTransitionKit(from, "closed")).toBe(true);
    }
    expect(CLOSABLE_STATUSES).toEqual(OPEN_STATUSES);
  });

  it("never closes out a completed or cancelled kit, and a closed kit is final", () => {
    expect(canTransitionKit("completed", "closed")).toBe(false);
    expect(canTransitionKit("cancelled", "closed")).toBe(false);
    expect(allowedNextStatuses("closed")).toHaveLength(0);
    expect(() => assertKitTransition("closed", "closed")).toThrow(/already/);
    expect(() => assertKitTransition("closed", "completed")).toThrow(KitTransitionError);
  });

  it("keeps closed kits out of the open pipeline", () => {
    expect(OPEN_STATUSES).not.toContain("closed");
    expect(PIPELINE_STATUSES).not.toContain("closed");
    expect(notificationForStatus("closed")).toBeNull();
  });

  it("describes every close-out reason for staff and customers", () => {
    expect(KIT_CLOSE_REASONS).toEqual(["damaged_in_transit", "lost_in_transit", "unable_to_process"]);
    for (const r of KIT_CLOSE_REASONS) {
      const m = KIT_CLOSE_REASON_META[r];
      for (const text of [m.label, m.description, m.customerTitle, m.customerMessage]) {
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toMatch(/[\u2013\u2014]/);
      }
    }
  });

  it("treats cancelled as terminal", () => {
    expect(allowedNextStatuses("cancelled")).toHaveLength(0);
  });

  it("every status is reachable from ordered", () => {
    const seen = new Set<KitStatus>(["ordered"]);
    const queue: KitStatus[] = ["ordered"];
    while (queue.length) {
      for (const next of allowedNextStatuses(queue.shift()!)) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect([...seen].sort()).toEqual([...KIT_STATUSES].sort());
  });

  it("maps customer notifications", () => {
    expect(notificationForStatus("in_transit")).toBe("kit_in_transit");
    expect(notificationForStatus("shipped")).toBeNull();
    expect(notificationForStatus("received_at_lab")).toBe("kit_received");
    expect(notificationForStatus("completed")).toBe("results_ready");
    expect(notificationForStatus("processing")).toBeNull();
  });

  it("only lets a kit be completed once a result is released and none is waiting", () => {
    const of = (...statuses: string[]) => canCompleteKit(statuses.map((status) => ({ status })));
    expect(of()).toBe(false);
    expect(of("pending")).toBe(false);
    expect(of("rerun")).toBe(false);
    expect(of("released", "pending")).toBe(false);
    expect(of("released")).toBe(true);
    expect(of("rerun", "released", "discarded")).toBe(true);
  });
});
