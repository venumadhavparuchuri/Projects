"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AccountPanel, CustomerPicker } from "@/components/AccountPanel";
import Markdown from "@/components/Markdown";
import Steps, { Step } from "@/components/Steps";
import { Account, AgentEvent, Customer, Health, decide, getAccount, getCustomers, getHealth, resetDemo, sendMessage, startSession } from "@/lib/api";

interface Confirmation {
  actionId: string;
  description: string;
  state: "waiting" | "approved" | "declined";
}

interface Turn {
  id: number;
  role: "user" | "agent";
  text: string;
  steps: Step[];
  confirmations: Confirmation[];
  error?: string;
  streaming?: boolean;
}

const SUGGESTIONS: Record<string, string[]> = {
  cus_maya: ["Where is my keyboard?", "I want to return the headphones", "Please cancel my mouse order", "Can you recommend wireless earbuds under $60?"],
  cus_arjun: ["I want to return my monitor", "Cancel my laptop stand order", "How long do refunds take?", "What's the status of order 1001?"],
  cus_sofia: ["My watch is late, where is it?", "I want to return something from order 1008", "How much does express shipping cost?", "I need to speak to a real person"],
};

let nextId = 1;

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState<string>("cus_maya");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const waiting = turns.some((t) => t.confirmations.some((c) => c.state === "waiting"));

  const accountRef = useRef<Account | null>(null);
  const refreshAccount = useCallback(async (sid: string, highlight = false) => {
    const next = await getAccount(sid);
    const prev = accountRef.current;
    accountRef.current = next;
    setAccount(next);
    if (highlight && prev) {
      // Briefly highlight orders whose status the agent just changed.
      const before = new Map(prev.orders.map((o) => [o.order_id, o.status]));
      const diff = new Set(next.orders.filter((o) => before.get(o.order_id) !== o.status).map((o) => o.order_id));
      setChanged(diff);
      if (diff.size) setTimeout(() => setChanged(new Set()), 2500);
    }
  }, []);

  const openSession = useCallback(
    async (cid: string) => {
      try {
        setError("");
        const { session_id } = await startSession(cid);
        setCustomerId(cid);
        setSessionId(session_id);
        setTurns([]);
        await refreshAccount(session_id);
      } catch (err) {
        setError((err as Error).message);
      }
    },
    [refreshAccount],
  );

  useEffect(() => {
    // Load status and the demo customers, then start a conversation as the first one.
    Promise.all([getHealth(), getCustomers()])
      .then(([h, c]) => {
        setHealth(h);
        setCustomers(c);
        return openSession("cus_maya");
      })
      .catch((err) => setError((err as Error).message));
  }, [openSession]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const update = (id: number, change: (t: Turn) => Turn) => setTurns((list) => list.map((t) => (t.id === id ? change(t) : t)));

  /** Applies one streamed agent event to the agent's turn. */
  const apply = (turnId: number) => (e: AgentEvent) => {
    if (e.type === "tool_call") update(turnId, (t) => ({ ...t, steps: [...t.steps, { id: e.id, name: e.name, args: e.args }] }));
    else if (e.type === "tool_result")
      update(turnId, (t) => {
        const exists = t.steps.some((s) => s.id === e.id);
        const steps = exists
          ? t.steps.map((s) => (s.id === e.id ? { ...s, result: e.result, ok: e.ok } : s))
          : [...t.steps, { id: e.id, name: e.name, args: {}, result: e.result, ok: e.ok }];
        return { ...t, steps };
      });
    else if (e.type === "confirmation")
      update(turnId, (t) => ({ ...t, confirmations: [...t.confirmations, { actionId: e.action_id, description: e.description, state: "waiting" }] }));
    else if (e.type === "token") update(turnId, (t) => ({ ...t, text: t.text + e.text }));
    else if (e.type === "error") update(turnId, (t) => ({ ...t, error: e.message }));
  };

  async function run(turnId: number, work: (onEvent: (e: AgentEvent) => void) => Promise<void>) {
    setBusy(true);
    try {
      await work(apply(turnId));
    } catch (err) {
      update(turnId, (t) => ({ ...t, error: (err as Error).message }));
    } finally {
      update(turnId, (t) => ({ ...t, streaming: false }));
      setBusy(false);
      if (sessionId) refreshAccount(sessionId, true).catch(() => {});
    }
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy || waiting || !sessionId) return;
    setInput("");
    const agentTurn: Turn = { id: nextId++, role: "agent", text: "", steps: [], confirmations: [], streaming: true };
    setTurns((list) => [...list, { id: nextId++, role: "user", text: q, steps: [], confirmations: [] }, agentTurn]);
    await run(agentTurn.id, (onEvent) => sendMessage(sessionId, q, onEvent));
  }

  async function answer(turnId: number, actionId: string, approve: boolean) {
    if (!sessionId) return;
    update(turnId, (t) => ({
      ...t,
      streaming: true,
      confirmations: t.confirmations.map((c) => (c.actionId === actionId ? { ...c, state: approve ? "approved" : "declined" } : c)),
    }));
    await run(turnId, (onEvent) => decide(sessionId, actionId, approve, onEvent));
  }

  async function reset() {
    await resetDemo();
    await openSession(customerId);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(input);
  }

  const customer = customers.find((c) => c.id === customerId);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 sm:px-6">
        <button className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 lg:hidden" onClick={() => setPanelOpen((o) => !o)} aria-label="Toggle account panel">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
          </svg>
        </button>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 5h16v11H8l-4 4zM8 10h.01M12 10h.01M16 10h.01" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div>
          <h1 className="text-base leading-tight font-bold">ShopAssist</h1>
          <p className="hidden text-xs text-gray-500 sm:block">AI support agent that uses tools and asks before it acts</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {health && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${health.mode === "llm" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
              title={`${health.tools.length} tools available`}
            >
              {health.mode === "llm" ? (
                <>
                  <span className="hidden sm:inline">Model: </span>
                  {health.model}
                </>
              ) : (
                <>
                  Offline<span className="hidden sm:inline"> planner</span>
                </>
              )}
            </span>
          )}
          <button onClick={reset} disabled={busy} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            Reset<span className="hidden sm:inline"> demo</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className={`${panelOpen ? "fixed inset-y-0 left-0 z-30 shadow-xl" : "hidden"} w-72 shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50 p-4 lg:static lg:block lg:shadow-none`}>
          <CustomerPicker
            customers={customers}
            current={customerId}
            disabled={busy || waiting}
            onPick={(id) => {
              setPanelOpen(false);
              if (id !== customerId) openSession(id);
            }}
          />
          <AccountPanel account={account} changed={changed} />
        </aside>
        {panelOpen && <div className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setPanelOpen(false)} />}

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
              {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
              {turns.length === 0 ? (
                <div className="pt-4 text-center sm:pt-10">
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Hi {customer?.name.split(" ")[0] ?? "there"}, how can I help?</h2>
                  <p className="mx-auto mt-3 max-w-lg text-gray-600">
                    I can track orders, find products, answer policy questions, cancel orders and start returns. I&apos;ll always ask before changing anything.
                  </p>
                  {health?.mode === "offline" && (
                    <p className="mx-auto mt-4 max-w-lg rounded-xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900">
                      <strong>Offline planner:</strong> no language model is configured, so a rule-based planner chooses the tools. Set{" "}
                      <code className="rounded bg-amber-100 px-1">LLM_MODEL</code> to let a real model plan.
                    </p>
                  )}
                  <div className="mt-8 grid gap-2 text-left sm:grid-cols-2">
                    {(SUGGESTIONS[customerId] ?? []).map((s) => (
                      <button
                        key={s}
                        onClick={() => ask(s)}
                        className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 transition hover:border-indigo-500 hover:text-indigo-700 hover:shadow-sm"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {turns.map((t) =>
                    t.role === "user" ? (
                      <div key={t.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-white">{t.text}</div>
                      </div>
                    ) : (
                      <div key={t.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm" data-testid="agent-turn">
                        <Steps steps={t.steps} />
                        {t.confirmations.map((c) => (
                          <div
                            key={c.actionId}
                            className={`mb-3 rounded-xl border p-4 ${c.state === "waiting" ? "border-amber-300 bg-amber-50" : c.state === "approved" ? "border-emerald-200 bg-emerald-50" : "border-gray-200 bg-gray-50"}`}
                          >
                            <div className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
                              {c.state === "waiting" ? "Approval needed" : c.state === "approved" ? "Approved" : "Declined"}
                            </div>
                            <div className="mt-1 font-semibold text-gray-900">{c.description}</div>
                            {c.state === "waiting" && (
                              <div className="mt-3 flex gap-2">
                                <button
                                  onClick={() => answer(t.id, c.actionId, true)}
                                  disabled={busy}
                                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => answer(t.id, c.actionId, false)}
                                  disabled={busy}
                                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                >
                                  Decline
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {t.text ? (
                          <div className="text-gray-800">
                            <Markdown text={t.text} streaming={t.streaming} />
                          </div>
                        ) : t.streaming && !t.confirmations.some((c) => c.state === "waiting") ? (
                          <div className="flex items-center gap-2 text-sm text-gray-500">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-500" />
                            Working on it…
                          </div>
                        ) : null}
                        {t.error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t.error}</p>}
                      </div>
                    ),
                  )}
                  <div ref={bottom} />
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-gray-200 bg-white px-4 py-3 sm:px-6">
            <form onSubmit={submit} className="mx-auto flex max-w-3xl items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1000}
                disabled={waiting}
                placeholder={waiting ? "Approve or decline the action above first" : "Ask about an order, a product or a policy…"}
                className="h-11 flex-1 rounded-xl border border-gray-300 px-4 text-[15px] outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 disabled:bg-gray-50"
                aria-label="Message"
              />
              <button type="submit" disabled={busy || waiting || !input.trim()} className="h-11 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                Send
              </button>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
