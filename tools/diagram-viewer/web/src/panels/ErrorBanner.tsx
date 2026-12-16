import { TriangleAlert } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  /** False when the diagram never compiled, so there is nothing behind the banner. */
  hasFallback: boolean;
}

/** D2 compiler output, shown over the last good render. */
export function ErrorBanner({ message, hasFallback }: ErrorBannerProps) {
  return (
    <div className="pointer-events-auto w-[min(720px,calc(100%-2rem))] overflow-hidden rounded-xl border border-red-200 bg-white shadow-lg">
      <div className="flex items-center gap-2 border-b border-red-100 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800">
        <TriangleAlert size={16} className="shrink-0" />
        Erro ao compilar o diagrama
        {hasFallback && <span className="ml-auto text-xs font-normal text-red-700/80">mostrando a última versão válida</span>}
      </div>
      <pre className="max-h-48 overflow-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-slate-800">
        {message}
      </pre>
    </div>
  );
}
