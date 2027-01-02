import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useAppStore();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-14 right-4 z-[90] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-cv-online shrink-0" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-cv-offline shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-cv-warning shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-cv-connecting shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 bg-cv-surface2 border border-cv-border rounded-lg px-3.5 py-2.5 shadow-2xl min-w-[260px] max-w-[360px]"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-cv-text">{t.title}</div>
              {t.description && (
                <div className="text-[11px] text-cv-text-secondary mt-0.5 leading-snug">{t.description}</div>
              )}
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-cv-muted hover:text-cv-text p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
