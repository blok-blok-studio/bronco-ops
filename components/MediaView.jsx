"use client";

import { useRef, useState } from "react";
import { deleteMedia, toast } from "@/lib/actions";
import { uploadMedia } from "@/lib/media";

// Media library: every job photo/video in one place, ready to reuse for
// content (socials, before/afters, reviews proof).

export default function MediaView({ state }) {
  const media = state.media || [];
  const [filter, setFilter] = useState("all");
  const [jobId, setJobId] = useState("");
  const [busy, setBusy] = useState(0);
  const fileRef = useRef(null);

  const shown = media.filter((m) => filter === "all" || m.type === filter);
  const activeJobs = state.jobs;

  const onFiles = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    for (const f of files) {
      setBusy((n) => n + 1);
      try {
        await uploadMedia(f, { jobId: jobId || null });
      } catch {
        toast({ kind: "notif", body: `Upload failed for ${f.name}. Try again.` });
      }
      setBusy((n) => n - 1);
    }
  };

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ kind: "notif", body: "Link copied. Paste it anywhere." });
    } catch {
      prompt("Copy the link:", url);
    }
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-graphite/60 p-3">
        <div className="flex items-center gap-1.5">
          {[
            ["all", "All"],
            ["image", "Photos"],
            ["video", "Videos"],
            ["document", "Docs"],
          ].map(([v, label]) => (
            <button
              key={v}
              onClick={() => setFilter(v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                filter === v ? "bg-brand text-white" : "bg-white/5 text-slate-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
          <span className="pl-2 text-[11px] text-slate-600">
            {shown.length} asset{shown.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60 sm:flex-none"
          >
            <option value="">No job link</option>
            {activeJobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.customer.name} · {j.service.slice(0, 22)}
              </option>
            ))}
          </select>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*,application/pdf"
            multiple
            onChange={onFiles}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright"
          >
            {busy > 0 ? `Uploading ${busy}…` : "⬆ Upload photos / videos"}
          </button>
        </div>
      </div>

      {shown.length === 0 && (
        <p className="rounded-xl border border-dashed border-white/10 p-10 text-center text-sm text-slate-600">
          Job photos and videos land here automatically at close-out, or upload anything above.
          Everything is saved and ready to reuse for content.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((m) => (
          <div key={m.id} className="group overflow-hidden rounded-xl border border-white/10 bg-graphite">
            <div className="aspect-video w-full bg-black/40">
              {m.type === "video" ? (
                <video src={m.url} controls preload="metadata" className="h-full w-full object-contain" />
              ) : m.type === "document" ? (
                <a href={m.url} target="_blank" className="flex h-full w-full items-center justify-center text-4xl">
                  📄
                </a>
              ) : (
                <a href={m.url} target="_blank">
                  <img src={m.url} alt={m.note || "Job media"} className="h-full w-full object-cover" />
                </a>
              )}
            </div>
            <div className="flex items-center justify-between gap-1 p-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-chrome">
                  {m.customer || m.note || (m.type === "video" ? "Video" : "Photo")}
                </p>
                <p className="text-[10px] text-slate-600">
                  {new Date(m.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  {m.uploadedBy ? ` · ${m.uploadedBy}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => copy(m.url)}
                  title="Copy link"
                  className="rounded-md bg-white/5 px-2 py-1 text-[11px] font-bold text-silver hover:bg-white/15"
                >
                  🔗
                </button>
                <a
                  href={m.url}
                  download
                  target="_blank"
                  title="Download"
                  className="rounded-md bg-white/5 px-2 py-1 text-[11px] font-bold text-silver hover:bg-white/15"
                >
                  ⬇
                </a>
                <button
                  onClick={() => deleteMedia(m.id)}
                  title="Delete"
                  className="hidden rounded-md bg-white/5 px-2 py-1 text-[11px] font-bold text-slate-500 hover:bg-white/15 hover:text-red-400 group-hover:block pointer-coarse:block"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-700">
        Before/after shots and job-site clips are the best-performing content. Link them to a job
        so they file themselves.
      </p>
    </div>
  );
}
