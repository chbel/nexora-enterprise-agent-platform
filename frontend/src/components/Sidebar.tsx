"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { api, formatRelativeDate, KnowledgeDocument, ThreadSummary } from "@/lib/api";

interface SidebarProps {
  activeThread: string;
  refreshKey: number;
  onSelectThread: (id: string) => void;
  onNewThread: () => void;
  onThreadDeleted: (id: string) => void;
}

export function Sidebar({ activeThread, refreshKey, onSelectThread, onNewThread, onThreadDeleted }: SidebarProps) {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadThreads = useCallback(() => {
    api.listThreads().then(setThreads).catch(() => setThreads([]));
  }, []);
  const loadDocuments = useCallback(() => {
    api.listDocuments().then(setDocuments).catch(() => setDocuments([]));
  }, []);

  useEffect(loadThreads, [loadThreads, refreshKey]);
  useEffect(loadDocuments, [loadDocuments]);

  // Poll while a document is still being processed
  useEffect(() => {
    if (!documents.some((d) => d.status === "processing")) return;
    const timer = setTimeout(loadDocuments, 2000);
    return () => clearTimeout(timer);
  }, [documents, loadDocuments]);

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setNotice(null);
    try {
      for (const file of Array.from(files)) await api.uploadDocument(file);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
      loadDocuments();
    }
  };

  const deleteThread = async (id: string) => {
    await api.deleteThread(id).catch(() => undefined);
    onThreadDeleted(id);
    loadThreads();
  };

  const deleteDocument = async (id: string) => {
    await api.deleteDocument(id).catch(() => undefined);
    loadDocuments();
  };

  return (
    <aside className="w-72 bg-gray-900 border-r border-gray-800 flex flex-col">
      <div className="p-4 border-b border-gray-800">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-6 h-6 text-violet-400" />
          <span className="font-bold text-white">AgentAI</span>
        </div>
        <button
          onClick={onNewThread}
          className="w-full flex items-center gap-2 px-3 py-2 bg-violet-600 hover:bg-violet-700 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" /> New conversation
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1 min-h-0">
        <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-gray-500">Conversations</p>
        {threads.length === 0 && <p className="px-2 py-2 text-xs text-gray-500">No conversations yet.</p>}
        {threads.map((t) => (
          <div
            key={t.id}
            className={`group flex items-start gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
              activeThread === t.id ? "bg-gray-800 text-white" : "text-gray-400 hover:bg-gray-800 hover:text-white"
            }`}
            onClick={() => onSelectThread(t.id)}
          >
            <MessageSquare className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{t.title}</p>
              <p className="text-xs text-gray-500">{formatRelativeDate(t.updated_at)}</p>
            </div>
            <button
              title="Delete conversation"
              onClick={(e) => {
                e.stopPropagation();
                deleteThread(t.id);
              }}
              className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-opacity"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </nav>

      <section className="border-t border-gray-800 p-3 max-h-[45%] flex flex-col">
        <div className="flex items-center justify-between px-2 pb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Knowledge base</p>
          <button
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1 text-xs text-violet-300 hover:text-violet-200 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Upload
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.docx"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files)}
          />
        </div>
        {notice && <p className="px-2 pb-2 text-xs text-red-400">{notice}</p>}
        <div className="overflow-y-auto space-y-1">
          {documents.length === 0 && (
            <p className="px-2 text-xs text-gray-500">
              Upload PDF, TXT, MD or DOCX files. The agent answers from them and cites them.
            </p>
          )}
          {documents.map((d) => (
            <div key={d.id} className="group flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-gray-800">
              <FileText className="w-4 h-4 text-gray-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-200 truncate" title={d.filename}>{d.filename}</p>
                <p className="text-[11px] text-gray-500 truncate" title={d.error ?? undefined}>
                  {d.status === "ready" && `${d.chunks} chunk${d.chunks === 1 ? "" : "s"}`}
                  {d.status === "processing" && "Processing…"}
                  {d.status === "failed" && (d.error ?? "Failed")}
                </p>
              </div>
              {d.status === "ready" && <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />}
              {d.status === "processing" && <Loader2 className="w-3.5 h-3.5 text-gray-400 animate-spin flex-shrink-0" />}
              {d.status === "failed" && <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
              <button
                title="Remove document"
                onClick={() => deleteDocument(d.id)}
                className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-opacity"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
