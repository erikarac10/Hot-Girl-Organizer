import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getStorageProblem, STORAGE_ERROR_EVENT } from "../../data/storage";

/** Keep failed saves visible: closing an editor must never imply a failed write succeeded. */
export default function StorageStatus() {
  const [message, setMessage] = useState<string | null>(getStorageProblem);
  useEffect(() => {
    const onError = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") setMessage(event.detail);
    };
    const refresh = () => setMessage(getStorageProblem());
    window.addEventListener(STORAGE_ERROR_EVENT, onError);
    window.addEventListener("hgo-data-restored", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(STORAGE_ERROR_EVENT, onError);
      window.removeEventListener("hgo-data-restored", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  if (!message) return null;
  return createPortal(<aside className="hgo-storage-status" role="alert">
    <p>{message}</p>
    <button type="button" onClick={() => setMessage(null)} aria-label="Dismiss storage message">×</button>
  </aside>, document.body);
}
