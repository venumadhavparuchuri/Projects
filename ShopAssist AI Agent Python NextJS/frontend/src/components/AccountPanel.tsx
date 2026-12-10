import { Account, Customer } from "@/lib/api";

const STATUS: Record<string, string> = {
  processing: "bg-sky-100 text-sky-800",
  shipped: "bg-amber-100 text-amber-800",
  delivered: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-gray-200 text-gray-600",
};

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("");
}

export function CustomerPicker({ customers, current, onPick, disabled }: { customers: Customer[]; current?: string; onPick: (id: string) => void; disabled: boolean }) {
  return (
    <div>
      <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">Signed in as</h2>
      <div className="grid gap-1.5">
        {customers.map((c) => (
          <button
            key={c.id}
            onClick={() => onPick(c.id)}
            disabled={disabled}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition disabled:opacity-60 ${
              current === c.id ? "border-indigo-500 bg-white shadow-sm" : "border-transparent hover:bg-white"
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{initials(c.name)}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-gray-800">{c.name}</span>
              <span className="block text-xs text-gray-500">
                {c.tier} · {c.orders} orders
              </span>
            </span>
          </button>
        ))}
      </div>
      <p className="mt-2 px-1 text-xs text-gray-500">Demo customers. The agent can only see the selected customer&apos;s account.</p>
    </div>
  );
}

export function AccountPanel({ account, changed }: { account: Account | null; changed: Set<string> }) {
  if (!account) return null;
  return (
    <div className="mt-6">
      <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">Account (live)</h2>
      <ul className="space-y-1.5">
        {account.orders.map((o) => (
          <li
            key={o.order_id}
            className={`rounded-xl border bg-white px-3 py-2 text-xs transition ${changed.has(o.order_id) ? "border-indigo-400 ring-2 ring-indigo-100" : "border-gray-200"}`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-800">#{o.order_id}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${STATUS[o.status]}`}>{o.status}</span>
            </div>
            <div className="mt-1 truncate text-gray-600">{o.items.map((i) => i.name).join(", ")}</div>
            <div className="mt-0.5 text-gray-400">
              {o.total} · placed {o.placed_on}
            </div>
          </li>
        ))}
      </ul>
      {(account.returns.length > 0 || account.tickets.length > 0) && (
        <ul className="mt-3 space-y-1.5 text-xs">
          {account.returns.map((r) => (
            <li key={r.id} className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-violet-900">
              <b>{r.id}</b> · return of {r.sku} from #{r.order_id} · {r.status}
            </li>
          ))}
          {account.tickets.map((t) => (
            <li key={t.id} className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900">
              <b>{t.id}</b> · {t.priority} priority · {t.status}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
