import { Backpack, CheckCircle2, Coins, FlaskConical, Moon, Pickaxe, Skull, Sparkles, Star, Sword, TrendingUp, XCircle } from 'lucide-react';
import { OfflineReport } from '../types';
import Modal from './ui/Modal';
import { buttonClass } from './ui/styles';
import { formatDuration, formatNumber } from '../game/text';
import { OFFLINE_CAP_MS } from '../game/offline';

interface Props {
  report: OfflineReport;
  onClose: () => void;
}

/** Uvítací přehled toho, co gilda stihla, zatímco hru nikdo nesledoval. */
export default function OfflineReportModal({ report, onClose }: Props) {
  const wasCapped = report.elapsedMs > report.cappedMs;
  const rows: Array<{ icon: typeof Coins; label: string; value: number; className: string; always?: boolean; hint?: string }> = [
    { icon: CheckCircle2, label: 'Dokončené výpravy', value: report.questsCompleted, className: 'text-emerald-400', always: true },
    { icon: XCircle, label: 'Neúspěšné výpravy', value: report.questsFailed, className: 'text-rose-400', always: true },
    { icon: Coins, label: 'Vydělané zlato', value: report.goldEarned, className: 'text-amber-400', always: true },
    { icon: Star, label: 'Získané XP', value: report.xpEarned, className: 'text-indigo-400', always: true },
    { icon: TrendingUp, label: 'Nové úrovně', value: report.levelsGained ?? 0, className: 'text-fuchsia-300' },
    { icon: Pickaxe, label: 'Nasbírané suroviny', value: report.materialsEarned, className: 'text-sky-400', always: true },
    { icon: Sword, label: 'Nalezené předměty', value: report.itemsFound, className: 'text-purple-400' },
    { icon: Backpack, label: 'Prodáno z plné truhly', value: report.itemsSold ?? 0, className: 'text-amber-200', hint: report.salesGold ? `+${formatNumber(report.salesGold)} g` : undefined },
    { icon: Sparkles, label: 'Příhody na cestách', value: report.eventsFound ?? 0, className: 'text-amber-200' },
    { icon: FlaskConical, label: 'Vypité lektvary', value: report.potionsUsed ?? 0, className: 'text-emerald-300' },
    { icon: Skull, label: 'Padlí hrdinové', value: report.heroesDied ?? 0, className: 'text-rose-500' }
  ].filter(r => r.always || r.value > 0);

  return (
    <Modal
      title="Vítejte zpět"
      subtitle={`Gilda pracovala ${formatDuration(report.cappedMs)} bez vás.`}
      icon={<div className="w-11 h-11 rounded-xl bg-indigo-950/50 border border-indigo-500/40 flex items-center justify-center text-indigo-300"><Moon size={22} /></div>}
      onClose={onClose}
      size="sm"
      footer={<button onClick={onClose} className={buttonClass('primary', 'md', 'w-full')}>Pokračovat</button>}
    >
      <div className="flex flex-col gap-1.5">
        {rows.map(({ icon: Icon, label, value, className, hint }) => (
          <div key={label} className="flex items-center justify-between gap-2 bg-slate-900/50 border border-slate-800 rounded-lg px-3 py-2">
            <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Icon size={13} className={className} /> {label}
            </span>
            <span className={`text-sm font-mono font-black text-right ${value > 0 ? className : 'text-slate-600'}`}>
              {formatNumber(value)}
              {hint && <span className="block text-[10px] text-amber-300/80">{hint}</span>}
            </span>
          </div>
        ))}
      </div>
      {wasCapped && (
        <p className="text-[11px] text-slate-500 font-medium leading-relaxed border-l-2 border-slate-700 pl-3 mt-4">
          Byli jste pryč {formatDuration(report.elapsedMs)}, ale gilda dopočítává nejvýš {formatDuration(OFFLINE_CAP_MS)}. Delší nepřítomnost už se nesčítá.
        </p>
      )}
    </Modal>
  );
}
