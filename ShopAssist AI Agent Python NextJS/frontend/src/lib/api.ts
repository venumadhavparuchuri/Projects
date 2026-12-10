export interface Customer {
  id: string;
  name: string;
  email: string;
  tier: string;
  orders: number;
}

export interface OrderItem {
  sku: string;
  name: string;
  quantity: number;
  price: string;
}

export interface Order {
  order_id: string;
  status: "processing" | "shipped" | "delivered" | "cancelled";
  placed_on: string;
  delivered_on: string | null;
  total: string;
  items: OrderItem[];
  returnable?: boolean;
  return_window_ends?: string;
}

export interface Account {
  orders: Order[];
  returns: { id: string; order_id: string; sku: string; status: string; refund_cents: number }[];
  tickets: { id: string; summary: string; priority: string; status: string }[];
}

export interface Health {
  mode: "llm" | "offline";
  model: string | null;
  tools: { name: string; requires_confirmation: boolean }[];
}

export type AgentEvent =
  | { type: "tool_call"; id: string; name: string; args: Record<string, unknown> }
  | { type: "tool_result"; id: string; name: string; result: Record<string, unknown>; ok: boolean }
  | { type: "confirmation"; action_id: string; tool: string; args: Record<string, unknown>; description: string }
  | { type: "token"; text: string }
  | { type: "error"; message: string }
  | { type: "done"; mode: string; steps: number };

async function errorFrom(res: Response): Promise<Error> {
  try {
    const body = await res.json();
    const detail = typeof body.detail === "string" ? body.detail : body.detail?.[0]?.msg;
    return new Error(detail ?? `Request failed (${res.status})`);
  } catch {
    return new Error(res.status >= 500 ? "The server isn't responding. Is the backend running?" : `Request failed (${res.status})`);
  }
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  if (!res.ok) throw await errorFrom(res);
  return res.status === 204 ? (undefined as T) : res.json();
}

export const getHealth = () => json<Health>("/api/health");
export const getCustomers = () => json<Customer[]>("/api/customers");
export const getAccount = (sessionId: string) => json<Account>(`/api/sessions/${sessionId}/account`);
export const resetDemo = () => json<void>("/api/reset", { method: "POST" });
export const startSession = (customerId: string) =>
  json<{ session_id: string; customer: Customer }>("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customer_id: customerId }),
  });

/** POSTs and calls onEvent for each server-sent event as it arrives. */
async function stream(url: string, body: unknown, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw await errorFrom(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => l.slice(6))
        .join("");
      if (data) onEvent(JSON.parse(data));
    }
  }
}

export const sendMessage = (sessionId: string, text: string, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) =>
  stream(`/api/sessions/${sessionId}/messages`, { text }, onEvent, signal);

export const decide = (sessionId: string, actionId: string, approve: boolean, onEvent: (e: AgentEvent) => void) =>
  stream(`/api/sessions/${sessionId}/actions/${actionId}`, { approve }, onEvent);
