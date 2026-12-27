import { useNow } from '../hooks/useNow';
import { formatDuration } from '../game/text';

interface Props {
  /** Kdy výprava začala. */
  startedAt: number;
  /** Jak dlouho trvá, včetně zkrácení od vylepšení gildy. */
  durationMs: number;
  label?: string;
}

/**
 * Ukazatel postupu výpravy, který si čas měří sám – překresluje se jen tenhle
 * pruh, ne celé rozhraní.
 */
export default function QuestProgress({ startedAt, durationMs, label = 'Výprava' }: Props) {
  const now = useNow(250);
  const elapsed = Math.max(0, now - startedAt);
  const percent = durationMs > 0 ? Math.min(100, (elapsed / durationMs) * 100) : 100;
  const remainingMs = Math.max(0, durationMs - elapsed);

  return (
    <div>
      <div className="flex justify-between gap-2 text-[10px] uppercase font-bold mb-1 text-indigo-300">
        <span className="truncate">{label}</span>
        <span className="shrink-0 font-mono">{remainingMs > 0 ? formatDuration(remainingMs) : 'návrat…'}</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-indigo-400 rounded-full transition-[width] duration-200 ease-linear" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
