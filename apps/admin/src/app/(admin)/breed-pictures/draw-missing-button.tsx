"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@petwealth/ui";
import { drawMissingBreedAvatarsAction } from "./actions";

/**
 * "Draw missing pictures": draws every breed nobody has picked yet, 12 at a
 * time, so customers never wait for one in the pet form. Keep the page open
 * while it runs; stopping midway is fine, the next click carries on.
 */
export function DrawMissingButton({ missing }: { missing: number }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(missing);
  const [done, setDone] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  if (!missing && !done) return null;

  async function run() {
    const cost = Math.max(1, Math.round(left * 0.04));
    if (!confirm(`Draw pictures for ${left} breeds? About $${cost} in AI image costs, roughly a minute per 12. Keep this page open while it runs.`)) return;
    setRunning(true);
    setMessage(null);
    let total = 0;
    try {
      for (;;) {
        const r = await drawMissingBreedAvatarsAction();
        if (!r.ok) {
          setMessage({ ok: false, text: r.error });
          break;
        }
        total += r.data.drawn;
        setDone(total);
        setLeft(r.data.remaining);
        if (!r.data.remaining) {
          setMessage({ ok: true, text: `Done. Drew ${total} pictures.` });
          break;
        }
        if (!r.data.drawn) {
          setMessage({ ok: false, text: `Stopped: the image model failed for ${r.data.failed.join(", ")}. Try again in a minute.` });
          break;
        }
      }
    } catch {
      setMessage({ ok: false, text: `Stopped after ${total} pictures. Click again to carry on.` });
    } finally {
      setRunning(false);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm" disabled={running || !left} onClick={run}>
        <Sparkles className={running ? "size-3.5 animate-pulse" : "size-3.5"} aria-hidden />
        {running ? `Drawing… ${done} done, ${left} left` : `Draw missing pictures (${left})`}
      </Button>
      {message ? <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"}>{message.text}</p> : null}
    </div>
  );
}
