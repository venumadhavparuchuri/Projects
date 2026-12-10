"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AnswerText, SourceList } from "@/components/Answer";
import DocumentPanel from "@/components/DocumentPanel";
import {
  ChatTurn,
  DocumentInfo,
  Health,
  Source,
  deleteDocument,
  getHealth,
  listDocuments,
  streamChat,
  uploadDocument,
} from "@/lib/api";

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  notice?: string;
  error?: string;
  streaming?: boolean;
}

const SUGGESTIONS = [
  "How many vacation days do I get, and can I carry them over?",
  "What does error code E4 mean?",
  "When does the consumer lag alert page someone?",
  "How much can I spend on a hotel in Toronto?",
];

let nextId = 1;

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null);
  const [documents, setDocuments] = useState<DocumentInfo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState("");
  const [activeSource, setActiveSource] = useState<{ message: number; n: number } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const flash = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? "" : t)), 4500);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [h, docs] = await Promise.all([getHealth(), listDocuments()]);
      setHealth(h);
      setDocuments(docs);
    } catch (err) {
      flash((err as Error).message);
    }
  }, [flash]);

  useEffect(() => {
    // Load status and documents once on mount.
    refresh();
  }, [refresh]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const update = (id: number, change: (m: Message) => Message) =>
    setMessages((list) => list.map((m) => (m.id === id ? change(m) : m)));

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setQuestion("");
    setBusy(true);

    const history: ChatTurn[] = messages
      .filter((m) => !m.error && m.content)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));
    const userMsg: Message = { id: nextId++, role: "user", content: q, sources: [] };
    const reply: Message = { id: nextId++, role: "assistant", content: "", sources: [], streaming: true };
    setMessages((list) => [...list, userMsg, reply]);

    abort.current = new AbortController();
    try {
      await streamChat(
        { question: q, history, document_ids: selected.size ? [...selected] : undefined },
        (event) => {
          if (event.type === "sources") update(reply.id, (m) => ({ ...m, sources: event.sources }));
          else if (event.type === "token") update(reply.id, (m) => ({ ...m, content: m.content + event.text }));
          else if (event.type === "notice") update(reply.id, (m) => ({ ...m, notice: event.message }));
          else if (event.type === "error") update(reply.id, (m) => ({ ...m, error: event.message }));
        },
        abort.current.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        update(reply.id, (m) => ({ ...m, error: (err as Error).message }));
      }
    } finally {
      update(reply.id, (m) => ({ ...m, streaming: false }));
      setBusy(false);
      abort.current = null;
      inputRef.current?.focus();
    }
  }

  async function handleUpload(files: File[]) {
    setUploading(true);
    for (const file of files) {
      try {
        const doc = await uploadDocument(file);
        flash(`Added "${doc.name}": ${doc.pages} pages, ${doc.chunks} chunks.`);
      } catch (err) {
        flash(`${file.name}: ${(err as Error).message}`);
      }
    }
    setUploading(false);
    refresh();
  }

  async function handleDelete(doc: DocumentInfo) {
    if (!confirm(`Remove "${doc.name}"?`)) return;
    try {
      await deleteDocument(doc.id);
      setSelected((s) => {
        const next = new Set(s);
        next.delete(doc.id);
        return next;
      });
      refresh();
    } catch (err) {
      flash((err as Error).message);
    }
  }

  function cite(messageId: number, n: number) {
    setActiveSource({ message: messageId, n });
    document.getElementById(`msg-${messageId}`)?.querySelector(`#source-${n}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(question);
  }

  const offline = health && !health.llm.enabled;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 sm:px-6">
        <button
          className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 lg:hidden"
          onClick={() => setPanelOpen((o) => !o)}
          aria-label="Toggle documents"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
          </svg>
        </button>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h4" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        </div>
        <div>
          <h1 className="text-base leading-tight font-bold">DocChat</h1>
          <p className="hidden text-xs text-gray-500 sm:block">Answers from your PDFs, with page-level citations</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {health && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                offline ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
              }`}
              title={`Embeddings: ${health.embeddings}`}
            >
              {offline ? "Offline mode" : `Model: ${health.llm.model}`}
            </span>
          )}
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              disabled={busy}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              New chat
            </button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Documents */}
        <aside
          className={`${panelOpen ? "fixed inset-y-0 left-0 z-30 shadow-xl" : "hidden"} w-72 shrink-0 border-r border-gray-200 bg-gray-50 p-4 lg:static lg:block lg:shadow-none`}
        >
          <DocumentPanel
            documents={documents}
            selected={selected}
            uploading={uploading}
            onToggle={(id) =>
              setSelected((s) => {
                const next = new Set(s);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onClearSelection={() => setSelected(new Set())}
            onUpload={handleUpload}
            onDelete={handleDelete}
          />
        </aside>
        {panelOpen && <div className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setPanelOpen(false)} />}

        {/* Chat */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
              {messages.length === 0 ? (
                <div className="pt-6 text-center sm:pt-14">
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Ask anything about your documents</h2>
                  <p className="mx-auto mt-3 max-w-lg text-gray-600">
                    DocChat finds the most relevant passages with hybrid search and answers with citations you can click
                    to open the exact page.
                  </p>
                  {offline && (
                    <p className="mx-auto mt-4 max-w-lg rounded-xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900">
                      <strong>Offline mode:</strong> no language model is configured, so answers quote the best
                      matching sentences. Set <code className="rounded bg-amber-100 px-1">LLM_MODEL</code> to use OpenAI,
                      Groq or a local Ollama model.
                    </p>
                  )}
                  <div className="mt-8 grid gap-2 text-left sm:grid-cols-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        onClick={() => ask(s)}
                        className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 transition hover:border-brand-500 hover:text-brand-700 hover:shadow-sm"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <p className="mt-4 text-xs text-gray-500">Suggestions use the sample documents on the left.</p>
                </div>
              ) : (
                <div className="space-y-8">
                  {messages.map((m) =>
                    m.role === "user" ? (
                      <div key={m.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-white">{m.content}</div>
                      </div>
                    ) : (
                      <div key={m.id} id={`msg-${m.id}`} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                        {m.notice && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{m.notice}</p>}
                        {m.content ? (
                          <AnswerText text={m.content} sources={m.sources} streaming={!!m.streaming} onCite={(n) => cite(m.id, n)} />
                        ) : m.streaming ? (
                          <div className="flex items-center gap-2 text-sm text-gray-500">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-brand-500" />
                            Searching your documents…
                          </div>
                        ) : null}
                        {m.error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{m.error}</p>}
                        <SourceList
                          sources={m.sources}
                          text={m.content}
                          streaming={!!m.streaming}
                          active={activeSource?.message === m.id ? activeSource.n : null}
                        />
                      </div>
                    ),
                  )}
                  <div ref={bottom} />
                </div>
              )}
            </div>
          </div>

          {/* Composer */}
          <div className="border-t border-gray-200 bg-white px-4 py-3 sm:px-6">
            <form onSubmit={submit} className="mx-auto flex max-w-3xl items-end gap-2">
              <textarea
                ref={inputRef}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    ask(question);
                  }
                }}
                rows={1}
                maxLength={1000}
                placeholder={selected.size ? `Ask about ${selected.size} selected document(s)…` : "Ask about your documents…"}
                className="max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-gray-300 px-4 py-2.5 text-[15px] outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-100"
                aria-label="Your question"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={() => abort.current?.abort()}
                  className="h-11 rounded-xl border border-gray-300 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!question.trim()}
                  className="h-11 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                >
                  Ask
                </button>
              )}
            </form>
          </div>
        </main>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
