import React, { useState } from 'react';
import { LayoutGrid, X, Check, Minus, Plus, ChevronDown, Wrench } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { computeGridTemplate } from '../../utils/layoutEngine';
import type { LayoutFitEngine } from '../../types';

const PRESET_COUNTS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 16, 0]; // 0 = All cameras

const MiniPreview: React.FC<{ count: number; active: boolean; engine: LayoutFitEngine }> = ({
  count,
  active,
  engine,
}) => {
  const n = count === 0 ? 18 : count;
  const tpl = computeGridTemplate(n, engine);
  const fillColor = active ? 'bg-cv-accent' : 'bg-[#b59f99]/75';

  return (
    <div
      className="w-full h-[54px] rounded-[4px] overflow-hidden grid"
      style={{
        gridTemplateRows: `repeat(${tpl.rows}, minmax(0, 1fr))`,
        gridTemplateColumns: `repeat(${tpl.cols}, minmax(0, 1fr))`,
        gap: '2.5px',
      }}
    >
      {tpl.tiles.map((t, idx) => (
        <div
          key={idx}
          className={`${fillColor} rounded-[1.5px]`}
          style={{
            gridRow: `${t.row + 1} / span ${t.rowSpan}`,
            gridColumn: `${t.col + 1} / span ${t.colSpan}`,
          }}
        />
      ))}
    </div>
  );
};

export const LayoutSelector: React.FC = () => {
  const {
    layoutSelectorOpen,
    setLayoutSelectorOpen,
    layoutCount,
    layoutEngine,
    setLayoutCount,
    setLayoutEngine,
    setActiveTab,
  } = useAppStore();

  const [tab, setTab] = useState<'presets' | 'focus' | 'custom' | 'saved'>('presets');
  const [draftCount, setDraftCount] = useState<number>(layoutCount === 0 ? 8 : layoutCount);
  const [draftAll, setDraftAll] = useState<boolean>(layoutCount === 0);
  const [draftEngine, setDraftEngine] = useState<LayoutFitEngine>(layoutEngine);

  if (!layoutSelectorOpen) return null;

  const selectedPreset = draftAll ? 0 : draftCount;

  const apply = () => {
    setLayoutEngine(draftEngine);
    setLayoutCount(draftAll ? 0 : draftCount);
    setLayoutSelectorOpen(false);
  };

  return (
    <div className="fixed layout-panel right-4 z-50 w-[560px] max-w-[calc(100vw-32px)] bg-cv-surface border border-cv-border rounded-[14px] shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden">
      {/* Header */}
      <div className="px-5 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <LayoutGrid className="w-5 h-5 text-[#ff9485]" />
          <h2 className="text-[18px] font-semibold text-cv-text">Camera Layout</h2>
        </div>
        <button
          onClick={() => setLayoutSelectorOpen(false)}
          className="p-1 text-cv-text-secondary hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-5 border-b border-cv-border-subtle flex items-center gap-6">
        {(
          [
            { id: 'presets', label: 'Presets' },
            { id: 'focus', label: 'Focus' },
            { id: 'custom', label: 'Custom' },
            { id: 'saved', label: 'Saved' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              if (t.id === 'focus') setDraftEngine('focus');
              if (t.id === 'presets') setDraftEngine('smart');
            }}
            className={`relative py-2.5 text-[13px] font-medium transition-colors ${
              tab === t.id ? 'text-[#fff8f1]' : 'text-cv-text-secondary hover:text-[#e9dad4]'
            }`}
          >
            {t.label}
            {tab === t.id && (
              <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-cv-accent rounded-t" />
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="p-5">
        <div className="grid grid-cols-4 gap-2.5">
          {PRESET_COUNTS.map((count) => {
            const active = selectedPreset === count;
            return (
              <button
                key={count}
                onClick={() => {
                  if (count === 0) {
                    setDraftAll(true);
                  } else {
                    setDraftAll(false);
                    setDraftCount(count);
                  }
                }}
                className={`relative p-2.5 rounded-[10px] border text-center transition-all ${
                  active
                    ? 'bg-[#56222a] border-cv-accent ring-1 ring-cv-accent'
                    : 'bg-cv-surface2 border-cv-border hover:border-[#7d5555]'
                }`}
              >
                {active && (
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-cv-accent text-white flex items-center justify-center shadow">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
                <MiniPreview count={count} active={active} engine={count === 8 ? 'focus' : draftEngine} />
                <div className={`mt-1.5 text-[12px] font-medium ${active ? 'text-[#fff8f1]' : 'text-[#e9dad4]'}`}>
                  {count === 0 ? 'All cameras' : count}
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom count + Smart Fit */}
        <div className="mt-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-[13px] font-medium text-[#f5e9e2]">Custom count</span>
            <div className="flex items-center bg-cv-bg border border-cv-border rounded-lg overflow-hidden">
              <button
                onClick={() => {
                  setDraftAll(false);
                  setDraftCount((c) => Math.max(1, c - 1));
                }}
                className="px-2.5 py-1.5 text-[#e9dad4] hover:bg-cv-elevated"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={64}
                value={draftAll ? '' : draftCount}
                placeholder="All"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 1 && v <= 64) {
                    setDraftAll(false);
                    setDraftCount(v);
                  }
                }}
                className="w-12 text-center bg-transparent text-[13px] font-mono text-cv-text focus:outline-none"
              />
              <button
                onClick={() => {
                  setDraftAll(false);
                  setDraftCount((c) => Math.min(64, c + 1));
                }}
                className="px-2.5 py-1.5 text-[#e9dad4] hover:bg-cv-elevated"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative">
            <select
              value={draftEngine}
              onChange={(e) => setDraftEngine(e.target.value as LayoutFitEngine)}
              className="appearance-none bg-cv-bg border border-cv-border rounded-lg pl-3.5 pr-9 py-1.5 text-[13px] text-[#f5e9e2] focus:outline-none focus:border-cv-accent cursor-pointer min-w-[140px]"
            >
              <option value="smart">Smart Fit</option>
              <option value="focus">Focus Layout</option>
              <option value="equal">Equal Grid</option>
            </select>
            <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 bg-[#22191b] border-t border-cv-border-subtle flex items-center justify-between">
        <button
          onClick={() => {
            setLayoutSelectorOpen(false);
            setActiveTab('builder');
          }}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[#ff9485] hover:text-[#ffccaa]"
        >
          <Wrench className="w-4 h-4" />
          Build custom layout
        </button>

        <button
          onClick={apply}
          className="bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium px-5 py-2 rounded-lg transition-colors"
        >
          Apply Layout
        </button>
      </div>
    </div>
  );
};
