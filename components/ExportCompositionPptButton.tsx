"use client";

import { useState } from "react";

import type { CompositionTotals, RegionalComposition } from "@/lib/compositionReport";

type ExportCompositionPptButtonProps = {
  composition: RegionalComposition[];
  periodLabel: string | null;
  totals: CompositionTotals;
};

export default function ExportCompositionPptButton({
  composition,
  periodLabel,
  totals,
}: ExportCompositionPptButtonProps) {
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);

  async function handleExport() {
    try {
      setExporting(true);
      setExported(false);
      const { downloadCompositionPpt } = await import("@/lib/compositionPpt");
      await downloadCompositionPpt({ composition, periodLabel, totals });
      setExported(true);
    } catch (error) {
      console.error("[PPT Export] Falha ao gerar apresentação", error);
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível gerar o PowerPoint.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleExport}
        disabled={exporting || composition.length === 0}
        className="inline-flex items-center rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {exporting ? "Exportando PPT..." : "Exportar PPT"}
      </button>
      {exported && (
        <span role="status" className="text-xs font-medium text-emerald-700">
          PowerPoint gerado com sucesso.
        </span>
      )}
    </div>
  );
}
