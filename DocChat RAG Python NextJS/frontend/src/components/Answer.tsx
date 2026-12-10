"use client";

import { Fragment, ReactNode, useState } from "react";
import { Source, pageUrl } from "@/lib/api";

/** Renders inline **bold** and [n] citation markers. */
function inline(text: string, sources: Source[], onCite: (n: number) => void): ReactNode[] {
  return text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g).map((part, i) => {
    const cite = part.match(/^\[(\d+)\]$/);
    if (cite) {
      const n = Number(cite[1]);
      const src = sources.find((s) => s.n === n);
      if (!src) return <Fragment key={i}>{part}</Fragment>;
      return (
        <button
          key={i}
          onClick={() => onCite(n)}
          title={`${src.document_name}, page ${src.page}`}
          className="mx-0.5 inline-flex h-5 min-w-5 -translate-y-px items-center justify-center rounded-md bg-brand-100 px-1 align-middle text-[11px] font-bold text-brand-700 hover:bg-brand-500 hover:text-white"
        >
          {n}
        </button>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** A small markdown subset: paragraphs, bullet and numbered lists, bold and citations. */
export function AnswerText({ text, sources, streaming, onCite }: { text: string; sources: Source[]; streaming: boolean; onCite: (n: number) => void }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className={`space-y-3 leading-relaxed text-gray-800 ${streaming ? "caret" : ""}`}>
      {blocks.map((block, bi) => {
        const lines = block.split("\n").filter((l) => l.trim());
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (isList) {
          const ordered = /^\s*\d/.test(lines[0]);
          const Tag = ordered ? "ol" : "ul";
          return (
            <Tag key={bi} className={`space-y-1.5 pl-5 ${ordered ? "list-decimal" : "list-disc"} marker:text-gray-400`}>
              {lines.map((l, li) => (
                <li key={li}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""), sources, onCite)}</li>
              ))}
            </Tag>
          );
        }
        return <p key={bi}>{inline(block, sources, onCite)}</p>;
      })}
    </div>
  );
}

export function SourceList({ sources, text, streaming, active }: { sources: Source[]; text: string; streaming: boolean; active: number | null }) {
  const [showAll, setShowAll] = useState(false);
  if (!sources.length || streaming) return null;

  // Show the passages the answer actually cites; the rest are one click away.
  const cited = new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
  const primary = cited.size ? sources.filter((s) => cited.has(s.n)) : sources;
  const hidden = sources.length - primary.length;
  const visible = showAll ? sources : primary;

  return (
    <div className="mt-4">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">Sources</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {visible.map((s) => (
          <a
            key={`${s.n}-${active === s.n}`}
            id={`source-${s.n}`}
            href={pageUrl(s.document_id, s.page)}
            target="_blank"
            rel="noreferrer"
            className={`block rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:border-brand-500 hover:shadow-sm ${
              active === s.n ? "highlight-source border-brand-500" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-brand-100 px-1 text-[11px] font-bold text-brand-700">
                {s.n}
              </span>
              <span className="truncate text-sm font-semibold text-gray-800">{s.document_name.replace(/\.pdf$/i, "")}</span>
              <span className="ml-auto shrink-0 text-xs text-gray-500">p. {s.page}</span>
            </div>
            <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-gray-600">{s.text}</p>
            <div className="mt-2 flex gap-2 text-[10px] font-medium text-gray-400">
              {s.bm25_rank && <span>keyword #{s.bm25_rank}</span>}
              {s.vector_rank && <span>semantic #{s.vector_rank}</span>}
              <span className="ml-auto text-brand-600">Open page →</span>
            </div>
          </a>
        ))}
      </div>
      {hidden > 0 && (
        <button onClick={() => setShowAll((v) => !v)} className="mt-2 text-xs font-medium text-gray-500 hover:text-brand-600">
          {showAll ? "Show cited sources only" : `Show all ${sources.length} passages that were searched`}
        </button>
      )}
    </div>
  );
}
