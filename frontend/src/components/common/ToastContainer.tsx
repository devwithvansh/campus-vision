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
            <CheckCircle2 className="w-4 h-4 text-[#22C58B] shrink-0" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#EF5350] shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[#F5B942] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#38BDF8] shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 bg-[#111923] border border-[#25303D] rounded-lg px-3.5 py-2.5 shadow-2xl min-w-[260px] max-w-[360px]"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-[#F1F5F9]">{t.title}</div>
              {t.description && (
                <div className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug">{t.description}</div>
              )}
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-[#64748B] hover:text-[#F1F5F9] p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
