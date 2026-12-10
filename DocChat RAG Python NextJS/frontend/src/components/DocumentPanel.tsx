"use client";

import { useRef, useState } from "react";
import { DocumentInfo, pageUrl } from "@/lib/api";

interface Props {
  documents: DocumentInfo[];
  selected: Set<string>;
  uploading: boolean;
  onToggle: (id: string) => void;
  onClearSelection: () => void;
  onUpload: (files: File[]) => void;
  onDelete: (doc: DocumentInfo) => void;
}

export default function DocumentPanel({ documents, selected, uploading, onToggle, onClearSelection, onUpload, onDelete }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    if (files.length) onUpload(files);
  };

  return (
    <div className="flex h-full flex-col">
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
          dragging ? "border-brand-500 bg-brand-50" : "border-gray-300 hover:border-brand-500 hover:bg-white"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-7 w-7 text-brand-500" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-sm font-semibold text-gray-800">{uploading ? "Reading your PDF…" : "Upload PDFs"}</span>
        <span className="text-xs text-gray-500">Drop files here or click to browse</span>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div className="mt-6 flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Documents</h2>
        {selected.size > 0 && (
          <button onClick={onClearSelection} className="text-xs font-medium text-brand-600 hover:underline">
            Search all
          </button>
        )}
      </div>
      <p className="mt-1 px-1 text-xs text-gray-500">
        {selected.size ? `Searching ${selected.size} selected` : "Searching all documents. Tick some to narrow it down."}
      </p>

      <ul className="mt-3 flex-1 space-y-1 overflow-y-auto">
        {documents.map((doc) => (
          <li key={doc.id} className="group flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-white">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-brand-600"
              checked={selected.has(doc.id)}
              onChange={() => onToggle(doc.id)}
              aria-label={`Search only in ${doc.name}`}
            />
            <div className="min-w-0 flex-1">
              <a
                href={pageUrl(doc.id, 1)}
                target="_blank"
                rel="noreferrer"
                className="block truncate text-sm font-medium text-gray-800 hover:text-brand-600"
                title={doc.name}
              >
                {doc.name.replace(/\.pdf$/i, "")}
              </a>
              <span className="text-xs text-gray-500">
                {doc.pages} {doc.pages === 1 ? "page" : "pages"} · {doc.chunks} chunks
                {doc.is_sample && <span className="ml-1.5 rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">SAMPLE</span>}
              </span>
            </div>
            <button
              onClick={() => onDelete(doc)}
              className="rounded p-1 text-gray-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus:opacity-100"
              aria-label={`Delete ${doc.name}`}
              title="Delete"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 7h12M9 7V5h6v2m-8 0 1 12h8l1-12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </li>
        ))}
        {documents.length === 0 && <li className="px-2 py-6 text-center text-sm text-gray-500">No documents yet.</li>}
      </ul>
    </div>
  );
}
