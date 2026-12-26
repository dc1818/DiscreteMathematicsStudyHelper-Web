import { useRef, useEffect, useState } from "react";
import { Cloud, X } from "lucide-react";
import { applyInterview, device, merge, snapshot, type Snapshot } from "./sync";
import type { Progress } from "./course";

type RecordState = {
  revision: string | null;
  progress: Snapshot | null;
  updated?: number;
};
async function send(method: string, payload?: Partial<RecordState>) {
  const response = await fetch("./api/progress", {
    method,
    headers: { "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store",
  });
  if (response.status === 409)
    throw Error(
      "Another session saved changes. Close and reopen Cloud to refresh.",
    );
  if (response.status === 401)
    throw Error("Sign in again to use cloud storage.");
  if (
    response.status === 404 ||
    !response.headers.get("Content-Type")?.includes("application/json")
  )
    throw Error(
      "Cloud sync is available on the hosted site. This copy saves progress in your browser.",
    );
  if (!response.ok)
    throw Error(
      "Cloud storage is unavailable. Your local progress is still here.",
    );
  const result = (await response.json()) as RecordState;
  if (result.progress) result.progress = snapshot(result.progress);
  return result;
}
export function CloudProgress({
  p,
  save,
  close,
}: {
  p: Progress;
  save: (s: Snapshot) => Promise<void>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [remote, setRemote] = useState<RecordState>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, warn] = useState("");
  async function run(action: "GET" | "PUT" | "DELETE" | "replace") {
    if (
      action === "DELETE" &&
      !confirm("Delete the saved cloud copy? Your browser copy stays here.")
    )
      return;
    if (
      action === "replace" &&
      !confirm(
        "Replace the cloud copy with progress on this device, including any undone items?",
      )
    )
      return;
    setBusy(true);
    warn("");
    setMessage("");
    try {
      if (action === "GET") setRemote(await send("GET"));
      else if (action === "DELETE") {
        setRemote(await send(action, { revision: remote!.revision }));
        setMessage("Cloud copy deleted.");
      } else {
        const local = device(p);
        const progress =
          action === "replace" || !remote?.progress
            ? local
            : merge(local, remote.progress);
        const result = await send("PUT", {
          revision: remote!.revision,
          progress,
        });
        setRemote(result);
        if (!result.progress) throw Error("Missing cloud data");
        applyInterview(result.progress);
        await save(result.progress);
        setMessage("Saved to this browser and your cloud account.");
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : "Sync failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    dialog.current?.showModal();
    void run("GET");
  }, []);
  return (
    <dialog
      className="cloud"
      ref={dialog}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={close}
      aria-labelledby="cloudTitle"
    >
      <div className="flex justify-between items-center gap-2">
        <h2 id="cloudTitle">Cloud progress</h2>
        <button
          disabled={busy}
          onClick={() => dialog.current?.close()}
          aria-label="Close"
        >
          <X />
        </button>
      </div>
      <p>
        Sync both study areas when you choose. This combines completed lessons,
        bookmarks, numbered readings, exercise IDs and review schedules for
        built-in cards. Each track keeps the furthest progress.
      </p>
      <p>
        PDFs, page ranges, answers, notes, custom cards, error logs and code
        stay on this device.
      </p>
      {remote && (
        <div className="cloudInfo">
          {remote.progress ? (
            <>
              <strong>
                Last saved {new Date(remote.updated!).toLocaleString()}
              </strong>
              <p>
                {remote.progress.watched.length} videos ·{" "}
                {remote.progress.read.length} readings ·{" "}
                {remote.progress.blocks.length} study blocks
              </p>
            </>
          ) : (
            "No cloud copy yet."
          )}
        </div>
      )}
      {busy && <p role="status">Contacting your account…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {remote && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => void run("PUT")}
        >
          <Cloud />
          {remote.progress ? "Merge and sync" : "Save to cloud"}
        </button>
      )}
      {remote?.progress && (
        <details>
          <summary>Manage cloud copy</summary>
          <button disabled={busy} onClick={() => void run("replace")}>
            Replace with this device
          </button>
          <button disabled={busy} onClick={() => void run("DELETE")}>
            Delete cloud copy
          </button>
        </details>
      )}
    </dialog>
  );
}
