import { useState, type ReactNode } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export interface ConfirmAction {
  title: string;
  description: ReactNode;
  details?: Array<{ label: string; value: string | number }>;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  loadingLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface ConfirmActionDialogProps {
  action: ConfirmAction;
  onClose: () => void;
}

export function ConfirmActionDialog({ action, onClose }: ConfirmActionDialogProps) {
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await action.onConfirm();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`confirm-dialog ${action.variant === 'danger' ? 'confirm-dialog-danger' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="confirm-dialog-icon">
          <AlertTriangle size={20} />
        </div>
        <div className="confirm-dialog-content">
          <div className="confirm-dialog-heading">
            <h2 id="confirm-dialog-title">{action.title}</h2>
            <button className="icon-button" type="button" onClick={onClose} aria-label="关闭确认弹窗">
              <X size={17} />
            </button>
          </div>
          <div className="confirm-dialog-description">{action.description}</div>
          {action.details?.length ? (
            <dl className="confirm-impact-list">
              {action.details.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose} disabled={loading}>
              {action.cancelLabel ?? '取消'}
            </button>
            <button
              className={action.variant === 'danger' ? 'primary-button danger-button' : 'primary-button'}
              type="button"
              onClick={() => void handleConfirm()}
              disabled={loading}
            >
              {loading ? <Loader2 className="button-spinner" size={15} /> : null}
              {loading ? action.loadingLabel ?? '处理中' : action.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
