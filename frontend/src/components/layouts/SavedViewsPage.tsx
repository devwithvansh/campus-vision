import React from 'react';
import { LayoutGrid, Plus, Trash2, Star, Play } from 'lucide-react';
import type { SavedView } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { api } from '../../services/api';

interface Props {
  views: SavedView[];
  onRefresh: () => void;
}

export const SavedViewsPage: React.FC<Props> = ({ views, onRefresh }) => {
  const { setActiveTab, setActiveCustomLayout, setSelectedCameraIds, addToast } = useAppStore();

  const applyView = (v: SavedView) => {
    const cfg = v.layout_configuration || {};
    if (v.layout_type === 'custom' && Array.isArray(cfg.tiles)) {
      setActiveCustomLayout({
        name: v.view_name,
        rows: cfg.rows || 3,
        cols: cfg.cols || 4,
        gap: cfg.gap ?? 6,
        snapToGrid: true,
        tiles: cfg.tiles,
      });
    } else {
      setActiveCustomLayout(null);
      if (v.cameras.length > 0) {
        setSelectedCameraIds(v.cameras.map((c) => c.camera_id));
      }
    }
    setActiveTab('live');
    addToast({ type: 'info', title: `Loaded view: ${v.view_name}` });
  };

  const handleDelete = async (v: SavedView) => {
    if (!window.confirm(`Delete saved view "${v.view_name}"?`)) return;
    try {
      await api.deleteView(v.id);
      onRefresh();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Delete failed', description: err?.message });
    }
  };

  const handleSetDefault = async (v: SavedView) => {
    try {
      await api.setDefaultView(v.id);
      onRefresh();
      addToast({ type: 'success', title: `Set "${v.view_name}" as default view` });
    } catch (err: any) {
      addToast({ type: 'error', title: 'Failed', description: err?.message });
    }
  };

  return (
    <div className="station-page flex-1 overflow-auto bg-cv-bg px-6 py-5">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[24px] font-semibold text-[#fff8f1]">Saved Views</h1>
          <p className="text-[13px] text-cv-text-secondary mt-1">
            Switch between camera walls or build a layout for a gate.
          </p>
        </div>
        <button
          onClick={() => setActiveTab('builder')}
          className="inline-flex items-center gap-2 bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium px-4 py-2 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Open Custom Layout Builder
        </button>
      </div>

      {views.length === 0 ? (
        <div className="view-empty bg-cv-surface border border-cv-border-subtle rounded-2xl p-12 text-center max-w-lg mx-auto mt-10">
          <LayoutGrid className="w-10 h-10 text-[#ff9485] mx-auto mb-3" />
          <h3 className="text-[16px] font-semibold text-cv-text">No saved views yet</h3>
          <p className="text-[13px] text-cv-text-secondary mt-1.5">
            Create your first custom monitoring layout using the snap-to-grid builder.
          </p>
          <button
            onClick={() => setActiveTab('builder')}
            className="mt-5 inline-flex items-center gap-2 bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium px-5 py-2.5 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Create Custom Layout
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {views.map((v) => (
            <div
              key={v.id}
              className="bg-cv-surface border border-cv-border-subtle hover:border-cv-border rounded-xl p-4 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-[#ff9485]" />
                    <h3 className="text-[15px] font-semibold text-cv-text">{v.view_name}</h3>
                  </div>
                  {v.is_default && (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#bc2632]/20 text-[#ff9485] border border-[#bc2632]/30">
                      Default
                    </span>
                  )}
                </div>
                <div className="text-[12px] text-cv-text-secondary mt-2 font-mono">
                  {v.layout_type.toUpperCase()} • {v.cameras.length} camera(s)
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-cv-border-subtle flex items-center justify-between">
                <button
                  onClick={() => applyView(v)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#ff9485] hover:text-[#ffccaa]"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Open View
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleSetDefault(v)}
                    title="Set as default"
                    className="p-1.5 rounded text-cv-muted hover:text-cv-warning"
                  >
                    <Star className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(v)}
                    title="Delete view"
                    className="p-1.5 rounded text-cv-muted hover:text-cv-offline"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
