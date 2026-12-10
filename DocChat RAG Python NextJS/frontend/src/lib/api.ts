export interface DocumentInfo {
  id: string;
  name: string;
  pages: number;
  chunks: number;
  size_bytes: number;
  is_sample: boolean;
  created_at: string;
}

export interface Source {
  n: number;
  document_id: string;
  document_name: string;
  page: number;
  text: string;
  score: number;
  bm25_rank: number | null;
  vector_rank: number | null;
}

export interface Health {
  status: string;
  embeddings: string;
  llm: { enabled: boolean; model: string | null };
  documents: number;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type ChatEvent =
  | { type: "sources"; sources: Source[] }
  | { type: "token"; text: string }
  | { type: "notice"; message: string }
  | { type: "error"; message: string }
  | { type: "done"; mode: "llm" | "offline"; model?: string };

async function errorFrom(res: Response): Promise<Error> {
  try {
    const body = await res.json();
    const detail = typeof body.detail === "string" ? body.detail : body.detail?.[0]?.msg;
    return new Error(detail ?? `Request failed (${res.status})`);
  } catch {
    return new Error(res.status >= 500 ? "The server isn't responding. Is the backend running?" : `Request failed (${res.status})`);
  }
}

export async function getHealth(): Promise<Health> {
  const res = await fetch("/api/health", { cache: "no-store" });
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function listDocuments(): Promise<DocumentInfo[]> {
  const res = await fetch("/api/documents", { cache: "no-store" });
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function uploadDocument(file: File): Promise<DocumentInfo> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/documents", { method: "POST", body: form });
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
  if (!res.ok) throw await errorFrom(res);
}

export function pageUrl(documentId: string, page: number): string {
  return `/api/documents/${documentId}/file#page=${page}`;
}

/**
 * Sends a question and calls `onEvent` for each server-sent event as it arrives.
 * The backend streams: one `sources` event, many `token` events, then `done`.
 */
export async function streamChat(
  body: { question: string; history: ChatTurn[]; document_ids?: string[] },
  onEvent: (event: ChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/chat", {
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
      const raw = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      let event = "message";
      let data = "";
      for (const line of raw.split("\n")) {
        if (line.startsWith("event: ")) event = line.slice(7);
        else if (line.startsWith("data: ")) data += line.slice(6);
      }
      if (!data) continue;
      const payload = JSON.parse(data);
      switch (event) {
        case "sources":
          onEvent({ type: "sources", sources: payload });
          break;
        case "token":
          onEvent({ type: "token", text: payload.text });
          break;
        case "notice":
        case "error":
          onEvent({ type: event, message: payload.message });
          break;
        case "done":
          onEvent({ type: "done", ...payload });
          break;
      }
    }
  }
}
