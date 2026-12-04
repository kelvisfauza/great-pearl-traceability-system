import { useEffect, useState } from "react";
import Layout from "@/components/Layout";
import StorePurchasesReport from "@/components/reports/StorePurchasesReport";
import InventoryBatchesReport from "@/components/reports/InventoryBatchesReport";
import { useAuth } from "@/contexts/AuthContext";

// View-only: no printing, downloads, copying or prices. Screenshots cannot be fully blocked
// by a browser, so the page blurs when it loses focus and carries a name watermark.
const OperationalReports = () => {
  const { employee } = useAuth();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    const keys = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "printscreen" || ((e.ctrlKey || e.metaKey) && ["p", "s", "c", "x", "a"].includes(k)) || (e.metaKey && e.shiftKey)) {
        e.preventDefault();
        if (k === "printscreen") navigator.clipboard?.writeText("").catch(() => {});
        setHidden(true);
      }
    };
    const hide = () => setHidden(true);
    const show = () => { if (!document.hidden) setHidden(false); };
    ["contextmenu", "copy", "cut", "dragstart", "selectstart"].forEach((t) => document.addEventListener(t, block));
    window.addEventListener("keydown", keys, true);
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    document.addEventListener("visibilitychange", () => (document.hidden ? hide() : show()));
    window.addEventListener("beforeprint", hide);
    return () => {
      ["contextmenu", "copy", "cut", "dragstart", "selectstart"].forEach((t) => document.removeEventListener(t, block));
      window.removeEventListener("keydown", keys, true);
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      window.removeEventListener("beforeprint", hide);
    };
  }, []);

  const mark = `${employee?.name || "Staff"} · ${employee?.email || ""} · view only`;

  return (
    <Layout title="Operational Reports" subtitle="View-only Store and Inventory reports">
      <style>{`@media print { .operational-protected { display: none !important; } }`}</style>
      <div className="operational-protected relative select-none" onClick={() => setHidden(false)}>
        <p className="mb-4 text-sm text-muted-foreground">View only: printing, downloading, copying and sharing are not allowed on this page.</p>
        <div className={hidden ? "pointer-events-none blur-xl" : ""} aria-hidden={hidden}>
          <div className="space-y-6">
            <StorePurchasesReport viewOnly />
            <InventoryBatchesReport viewOnly />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.08]" aria-hidden>
          {Array.from({ length: 30 }).map((_, i) => (
            <p key={i} className="whitespace-nowrap text-lg font-semibold -rotate-12" style={{ marginTop: 60 }}>{mark} &nbsp; {mark}</p>
          ))}
        </div>
        {hidden && <div className="absolute inset-0 flex items-start justify-center pt-24 text-sm font-medium">Content hidden. Tap here to continue viewing.</div>}
      </div>
    </Layout>
  );
};

export default OperationalReports;
