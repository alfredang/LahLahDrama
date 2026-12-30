// Where an update stands, as the desktop shell reports it (src-tauri/src/updates.rs). The words are the same in every LahLah app.
// Run from source in a browser, there is no shell: then only the version shows.
import { useEffect, useState } from "react";
import { version as built } from "../package.json";
import { editing } from "./clipboard";

export interface UpdateInfo {
  status: "none" | "unsupported" | "checking" | "current" | "available" | "downloading" | "ready" | "error";
  /** The newer version, once one is known. */
  version: string;
  percent: number;
  error: string;
  /** The switch "Update automatically". */
  auto: boolean;
  /** The version that is running. */
  current: string;
}

type Shell = { invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> };
const shell = (window as unknown as { __TAURI_INTERNALS__?: Shell }).__TAURI_INTERNALS__;
const NONE: UpdateInfo = { status: "unsupported", version: "", percent: 0, error: "Updates come with the desktop app.", auto: true, current: built };

/** Empty before the first check. */
export function updateText(s: UpdateInfo): string {
  switch (s.status) {
    case "none": return "";
    case "unsupported": return s.error;
    case "checking": return "Checking for updates…";
    case "current": return "LahLah Drama is up to date.";
    case "available": return `New version ${s.version} is available.`;
    case "downloading": return `Downloading version ${s.version}: ${s.percent}%`;
    case "ready": return `New version ${s.version} is available. Restart to update.`;
    case "error": return `The update could not be fetched: ${s.error}`;
  }
}

export function useUpdates(): UpdateInfo {
  const [info, set] = useState(NONE);
  useEffect(() => {
    if (!shell) return;
    const on = (e: Event) => set((e as CustomEvent<UpdateInfo>).detail);
    window.addEventListener("lahlah-update", on);
    shell.invoke<UpdateInfo>("update_state").then(set).catch(() => undefined);
    return () => window.removeEventListener("lahlah-update", on);
  }, []);
  return info;
}

const call = (command: string, args?: Record<string, unknown>) => void shell?.invoke(command, args).catch(() => undefined);

/** "Restart to update": shows only when a new version is downloaded, with `note` also which one. Asks first when a table has unsaved edits. */
export function RestartToUpdate({ info, note, className = "btn primary" }: { info: UpdateInfo; note?: boolean; className?: string }) {
  const [sure, setSure] = useState(false);
  if (info.status !== "ready") return null;
  const press = () => (editing.dirty && !sure ? setSure(true) : call("update_install"));
  return (
    <button className={className} title={`New version ${info.version} is available. Restart to update. It is also installed when you quit.`} onClick={press} onBlur={() => setSure(false)}>
      {note && !sure ? <span className="two-lines"><small>New version {info.version} is available</small>Restart to update</span> : sure ? "Restart without saving your changes" : "Restart to update"}
    </button>
  );
}

export function UpdatesCard() {
  const info = useUpdates();
  const text = updateText(info);
  return (
    <section className="card">
      <h3>Updates</h3>
      <p><b>LahLah Drama</b> version {info.current}</p>
      {info.status !== "unsupported" && (
        <label className="check">
          <input type="checkbox" checked={info.auto} onChange={(e) => call("update_set_auto", { on: e.target.checked })} />
          <span>
            <b>Update LahLah Drama automatically.</b> A newer version is downloaded in the background and installed when you quit, or at once with Restart to update.
          </span>
        </label>
      )}
      {text && <p className="hint" role="status">{text}</p>}
      <div className="actions">
        <RestartToUpdate info={info} className="primary" />
        {info.status === "available" && <button className="primary" onClick={() => call("update_download")}>Download and install</button>}
        {["none", "current", "error"].includes(info.status) && <button className="ghost" onClick={() => call("update_check")}>Check for updates</button>}
      </div>
    </section>
  );
}
