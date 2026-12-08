"use client";

import { useEffect, useRef } from "react";
import { buttonStyles } from "@/components/ui";

export function PrintButton({ autoPrint = false }: { autoPrint?: boolean }) {
  const didPrint = useRef(false);

  useEffect(() => {
    if (!autoPrint || didPrint.current) return;
    didPrint.current = true;
    // Small delay so the receipt renders fully before the print dialog opens.
    const timer = setTimeout(() => window.print(), 400);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  return (
    <button type="button" onClick={() => window.print()} className={buttonStyles("emerald")}>
      🖨️ Print receipt
    </button>
  );
}
