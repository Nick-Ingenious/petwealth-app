import { Check, Lock } from "lucide-react";
import { cn } from "@petwealth/ui";

export type StepState = "done" | "current" | "todo";

/** A later step that can't start yet, so its controls (like the FedEx code) don't pull attention ahead of the current one. */
export function Locked({ children }: { children: React.ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-base text-zinc-500">
      <Lock className="size-4" aria-hidden /> {children}
    </p>
  );
}

/** One step on the kit timeline. Plain markup, so both the server page and client steps can render it. */
export function Step({ n, title, state, children }: { n?: number; title: string; state: StepState; children: React.ReactNode }) {
  return (
    <li className="relative scroll-mt-6 pb-10 pl-12 last:pb-0">
      <span className={cn("absolute left-[15px] top-8 h-full w-1 rounded", state === "done" ? "bg-lime-600/70" : state === "current" ? "bg-amber-500" : "bg-zinc-200")} aria-hidden />
      <span
        className={cn(
          "absolute left-0 top-0 grid size-9 place-items-center rounded-full border-4",
          state === "done" ? "border-lime-600 bg-lime-600 text-white" : state === "current" ? "border-amber-500 bg-white" : "border-zinc-200 bg-white",
        )}
        aria-hidden
      >
        {state === "done" ? <Check className="size-4" /> : null}
      </span>
      <h2 className={cn("text-lg font-semibold uppercase tracking-wide", state === "done" ? "text-lime-700" : state === "current" ? "text-amber-600" : "text-zinc-400")}>
        {n ? `Step ${n}: ` : ""}
        {title}
      </h2>
      <div className="mt-2">{children}</div>
    </li>
  );
}
