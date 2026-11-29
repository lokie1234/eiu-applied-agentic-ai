"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import ManagerWorkSubmissionView, { type WorkItem } from "./ManagerWorkSubmissionView";
import { listenInteractive } from "@/lib/realtime/client";

export default function ManagerWorkSubmissionSlide({ sectionId, scale, isAdmin }: { sectionId: string; scale: number; isAdmin: boolean }) {
  const [items, setItems] = useState<WorkItem[]>([]);
  const [message, setMessage] = useState("");
  const [canDelete, setCanDelete] = useState(false);
  const revision = useRef(0);
  const url = `/api/sections/${encodeURIComponent(sectionId)}/work`;
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const requestRevision = ++revision.current;
    try {
      const response = await fetch(url, { cache: "no-store", signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Không tải được ý tưởng.");
      if (!signal?.aborted && requestRevision === revision.current) { setItems(data.items); setCanDelete(data.canDelete === true); setMessage(""); }
    } catch (error) { if (!signal?.aborted && requestRevision === revision.current) setMessage(error instanceof Error ? error.message : "Không tải được ý tưởng."); }
  }, [url]);
  useEffect(() => {

    const controller = new AbortController();
    void Promise.resolve().then(() => { if (!controller.signal.aborted) void refresh(controller.signal); });
    const stop = listenInteractive(sectionId, "showcase", () => void refresh(controller.signal));
    const onFocus = () => void refresh(controller.signal);
    window.addEventListener("focus", onFocus);
    return () => { controller.abort(); stop(); window.removeEventListener("focus", onFocus); };
  }, [sectionId, isAdmin, refresh]);
  async function submit(draft: {url:string;appUsername:string;appPassword:string}) {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Chưa gửi được ý tưởng. Vui lòng thử lại.");
  }
  async function remove(id: string) {
    const response = await fetch(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    const data = await response.json();
    if (!response.ok || data.deletedId !== id) throw new Error(data.message || "Chưa xóa được ý tưởng. Vui lòng thử lại.");
    revision.current++;
    setItems(current => current.filter(item => item.id !== id));
    void refresh();
  }
  async function removeAll() {
    const existing = new Set(items.map(item => item.id));
    const response = await fetch(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) });
    const data = await response.json();
    if (!response.ok || data.success !== true || typeof data.deletedCount !== "number") throw new Error(data.message || "Chưa xóa được tất cả ý tưởng. Vui lòng thử lại.");
    revision.current++;
    setItems(current => current.filter(item => !existing.has(item.id)));
    void refresh();
  }
  return <ManagerWorkSubmissionView key={isAdmin?"board":items[0]?.id||"new"} scale={scale} presenter={isAdmin} items={items} message={message} onSubmit={submit} onRefresh={() => void refresh()} onDelete={canDelete ? remove : undefined} onDeleteAll={canDelete ? removeAll : undefined} />;
}
