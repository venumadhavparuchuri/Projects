"use client";

import { useState } from "react";

export interface Step {
  id: string;
  name: string;
  args: Record<string, unknown> | string;
  result?: Record<string, unknown>;
  ok?: boolean;
}

const LABELS: Record<string, (a: Record<string, unknown>) => string> = {
  list_orders: (a) => (a.status ? `Listed ${a.status} orders` : "Listed orders"),
  get_order: (a) => `Looked up order #${a.order_id}`,
  track_shipment: (a) => `Tracked order #${a.order_id}`,
  search_products: (a) => `Searched products for "${a.query}"${a.max_price ? ` under $${a.max_price}` : ""}`,
  search_help_center: (a) => `Searched help centre for "${a.query}"`,
  cancel_order: (a) => `Cancel order #${a.order_id}`,
  start_return: (a) => `Return ${a.sku} from order #${a.order_id}`,
  create_support_ticket: (a) => `Created ${a.priority ?? "normal"}-priority ticket`,
};

function label(step: Step): string {
  const args = typeof step.args === "string" ? {} : step.args;
  return LABELS[step.name]?.(args) ?? step.name;
}

/** The agent's tool calls for one turn: what it did, whether it worked, and the raw data on click. */
export default function Steps({ steps }: { steps: Step[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!steps.length) return null;
  return (
    <ol className="mb-3 space-y-1.5 border-l-2 border-gray-200 pl-3">
      {steps.map((s) => {
        const pending = s.ok === undefined;
        return (
          <li key={s.id}>
            <button
              onClick={() => setOpen(open === s.id ? null : s.id)}
              className="flex w-full items-center gap-2 text-left text-xs text-gray-600 hover:text-gray-900"
              aria-expanded={open === s.id}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  pending ? "animate-pulse bg-gray-200" : s.ok ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                }`}
              >
                {pending ? "" : s.ok ? "✓" : "!"}
              </span>
              <span className="font-mono text-[11px] text-indigo-600">{s.name}</span>
              <span className="truncate">{label(s)}</span>
              <span className="ml-auto text-gray-400">{open === s.id ? "▾" : "▸"}</span>
            </button>
            {open === s.id && (
              <div className="mt-1.5 mb-2 grid gap-2 sm:grid-cols-2">
                <pre className="max-h-48 overflow-auto rounded-lg bg-gray-50 p-2 text-[11px] leading-snug text-gray-700">
                  <span className="text-gray-400">arguments </span>
                  {JSON.stringify(s.args, null, 2)}
                </pre>
                <pre className="max-h-48 overflow-auto rounded-lg bg-gray-50 p-2 text-[11px] leading-snug text-gray-700">
                  <span className="text-gray-400">result </span>
                  {s.result ? JSON.stringify(s.result, null, 2) : "…"}
                </pre>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
