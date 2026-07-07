import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert, X } from 'lucide-react';
import { ConfirmActionDialog, type ConfirmAction } from '../components/ConfirmActionDialog';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  type: ToastType;
  title: string;
  message?: string;
  reason?: string;
  durationMs?: number;
}

export type ConfirmOptions = Omit<ConfirmAction, 'onConfirm'>;

interface ToastItem extends ToastOptions {
  id: string;
}

interface FeedbackContextValue {
  showToast: (options: ToastOptions) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, reason?: string) => void;
  warning: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);
const defaultToastDuration = 3600;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const confirmResolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const dismissToast = useCallback((toastId: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== toastId));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const toast: ToastItem = { ...options, id };
      setToasts((current) => [toast, ...current].slice(0, 4));
      window.setTimeout(() => dismissToast(id), options.durationMs ?? defaultToastDuration);
    },
    [dismissToast]
  );

  const closeConfirm = useCallback(() => {
    confirmResolverRef.current?.(false);
    confirmResolverRef.current = null;
    setConfirmAction(null);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    confirmResolverRef.current?.(false);
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmAction({
        ...options,
        onConfirm: () => {
          resolve(true);
          confirmResolverRef.current = null;
        }
      });
    });
  }, []);

  const value = useMemo<FeedbackContextValue>(
    () => ({
      showToast,
      success: (title, message) => showToast({ type: 'success', title, message }),
      error: (title, reason) => showToast({ type: 'error', title, reason }),
      warning: (title, message) => showToast({ type: 'warning', title, message }),
      info: (title, message) => showToast({ type: 'info', title, message }),
      confirm
    }),
    [confirm, showToast]
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      {confirmAction ? <ConfirmActionDialog action={confirmAction} onClose={closeConfirm} /> : null}
    </FeedbackContext.Provider>
  );
}

function ToastViewport({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (toastId: string) => void }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-viewport" aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => (
        <article className={`toast toast-${toast.type}`} key={toast.id}>
          <span className="toast-icon">{toastIcon(toast.type)}</span>
          <div>
            <strong>{toast.title}</strong>
            {toast.message ? <p>{toast.message}</p> : null}
            {toast.reason ? <small>失败原因：{toast.reason}</small> : null}
          </div>
          <button className="icon-button" type="button" onClick={() => onDismiss(toast.id)} aria-label="关闭提示">
            <X size={15} />
          </button>
        </article>
      ))}
    </div>
  );
}

function toastIcon(type: ToastType) {
  if (type === 'success') return <CheckCircle2 size={18} />;
  if (type === 'error') return <AlertCircle size={18} />;
  if (type === 'warning') return <TriangleAlert size={18} />;
  return <Info size={18} />;
}

export function ButtonSpinner() {
  return <Loader2 className="button-spinner" size={15} aria-hidden="true" />;
}

export function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) {
    throw new Error('useFeedback must be used within FeedbackProvider');
  }
  return context;
}
