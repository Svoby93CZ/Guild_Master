import { ReactNode, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface Props {
  title: string;
  icon?: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

/**
 * Okno nad hrou. Na telefonu vyjíždí zespodu přes celou šířku, na větší
 * obrazovce je uprostřed. Zavírá se křížkem, klávesou Esc i klepnutím vedle.
 */
export default function Modal({ title, icon, subtitle, onClose, children, footer, size = 'md' }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end @md:items-center justify-center bg-black/70 backdrop-blur-sm @md:p-4 animate-fade-in"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'w-full gothic-panel rounded-t-2xl @md:rounded-2xl border border-amber-500/25 flex flex-col max-h-[92dvh] outline-none animate-sheet-in',
          SIZES[size]
        )}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800/80 shrink-0">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0 flex-1">
            <h2 className="font-gothic font-bold text-amber-100 text-lg tracking-wide truncate">{title}</h2>
            {subtitle && <div className="text-[11px] text-slate-400 font-medium">{subtitle}</div>}
          </div>
          <button
            onClick={onClose}
            className="p-2 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Zavřít"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 min-h-0">{children}</div>
        {footer && (
          <div className="px-4 py-3 border-t border-slate-800/80 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
