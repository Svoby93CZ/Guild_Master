/**
 * Potvrzovací dialogy a krátká oznámení. Nahrazují `window.confirm` a
 * `alert`, které na telefonu působí cize a v některých prohlížečích (třeba
 * v nainstalované aplikaci) se vůbec nezobrazí.
 */
import React, { ReactNode, createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import Modal from './Modal';
import { buttonClass } from './styles';
import { cn } from '../../lib/utils';

export type Tone = 'info' | 'success' | 'warning' | 'error';

export interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: number;
  message: ReactNode;
  tone: Tone;
  action?: ToastAction;
}

interface FeedbackApi {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  notify: (message: ReactNode, tone?: Tone, options?: { action?: ToastAction; duration?: number }) => void;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

export const useFeedback = (): FeedbackApi => {
  const api = useContext(FeedbackContext);
  if (!api) throw new Error('useFeedback se musí volat uvnitř FeedbackProvider.');
  return api;
};

const TONE_STYLES: Record<Tone, { icon: React.ElementType; className: string }> = {
  info: { icon: Info, className: 'border-slate-600 text-slate-100' },
  success: { icon: CheckCircle2, className: 'border-emerald-500/50 text-emerald-100' },
  warning: { icon: AlertTriangle, className: 'border-amber-500/50 text-amber-100' },
  error: { icon: XCircle, className: 'border-rose-500/60 text-rose-100' }
};

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>(resolve => setDialog({ ...options, resolve })),
    []
  );

  const dismissToast = useCallback((id: number) => setToasts(list => list.filter(t => t.id !== id)), []);

  const notify = useCallback<FeedbackApi['notify']>((message, tone = 'info', options = {}) => {
    const id = ++counter.current;
    setToasts(list => [...list.slice(-3), { id, message, tone, action: options.action }]);
    window.setTimeout(() => dismissToast(id), options.duration ?? 4500);
  }, [dismissToast]);

  const close = (ok: boolean) => {
    dialog?.resolve(ok);
    setDialog(null);
  };

  const api = useMemo(() => ({ confirm, notify }), [confirm, notify]);

  return (
    <FeedbackContext.Provider value={api}>
      {children}

      {dialog && (
        <Modal
          title={dialog.title}
          size="sm"
          onClose={() => close(false)}
          icon={
            <div className={cn(
              'w-10 h-10 rounded-xl border flex items-center justify-center',
              dialog.danger ? 'bg-rose-950/50 border-rose-500/40 text-rose-300' : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
            )}>
              <AlertTriangle size={20} />
            </div>
          }
          footer={
            <div className="flex gap-2 justify-end">
              <button onClick={() => close(false)} className={buttonClass('secondary', 'md')}>
                {dialog.cancelLabel ?? 'Zpět'}
              </button>
              <button autoFocus onClick={() => close(true)} className={buttonClass(dialog.danger ? 'danger' : 'primary', 'md')}>
                {dialog.confirmLabel ?? 'Potvrdit'}
              </button>
            </div>
          }
        >
          <div className="text-sm text-slate-300 leading-relaxed">{dialog.message}</div>
        </Modal>
      )}

      <div
        className="fixed left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 w-[min(92vw,26rem)] pointer-events-none
                   top-[calc(max(0.5rem,env(safe-area-inset-top))+3.5rem)] @4xl:top-auto @4xl:bottom-6"
        aria-live="polite"
      >
        {toasts.map(toast => {
          const { icon: Icon, className } = TONE_STYLES[toast.tone];
          return (
            <div
              key={toast.id}
              className={cn(
                'pointer-events-auto flex items-center gap-3 rounded-xl border bg-slate-950/95 backdrop-blur px-3.5 py-2.5 shadow-2xl animate-toast-in',
                className
              )}
              onClick={() => dismissToast(toast.id)}
            >
              <Icon size={18} className="shrink-0" />
              <div className="flex-1 text-xs font-semibold leading-snug">{toast.message}</div>
              {toast.action && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    toast.action!.onClick();
                    dismissToast(toast.id);
                  }}
                  className={buttonClass('primary', 'xs')}
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </FeedbackContext.Provider>
  );
}
