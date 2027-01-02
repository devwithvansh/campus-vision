import React from 'react';
import { X, Keyboard } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

const SHORTCUTS = [
  ['F', 'Toggle fullscreen monitoring'],
  ['Esc', 'Exit expanded view / close modal'],
  ['Space', 'Pause or resume slideshow'],
  ['← / →', 'Previous / Next slideshow slide'],
  ['1 – 9', 'Switch layout to 1–9 cameras'],
  ['0', 'Show all cameras'],
  ['L', 'Open layout selector'],
  ['C', 'Open camera selection drawer'],
  ['S', 'Open slideshow settings'],
  ['A', 'Open Add Camera modal'],
  ['B', 'Toggle camera sidebar'],
  ['H', 'Hide or reveal controls'],
  ['?', 'Toggle this shortcuts panel'],
];

export const KeyboardShortcutsModal: React.FC = () => {
  const { shortcutsOpen, setShortcutsOpen } = useAppStore();
  if (!shortcutsOpen) return null;

  return (
    <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-[460px] bg-cv-surface border border-cv-border rounded-[14px] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-cv-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#ff9485]" />
            <h3 className="text-[15px] font-semibold text-cv-text">Keyboard Shortcuts</h3>
          </div>
          <button onClick={() => setShortcutsOpen(false)} className="text-cv-text-secondary hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 divide-y divide-cv-border-subtle">
          {SHORTCUTS.map(([key, desc]) => (
            <div key={key} className="py-2 flex items-center justify-between text-[13px]">
              <span className="text-[#e9dad4]">{desc}</span>
              <kbd className="px-2 py-0.5 rounded bg-cv-bg border border-cv-border font-mono text-[11px] text-cv-text">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
