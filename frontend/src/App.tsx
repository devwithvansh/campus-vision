import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Menu,
  ChevronDown,
  LayoutGrid,
  Play,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { api } from './services/api';
import { useAppStore } from './stores/useAppStore';
import { useCameraStatusWS } from './hooks/useCameraStatusWS';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { computeGridTemplate } from './utils/layoutEngine';
import { TopNavigation } from './components/monitoring/TopNavigation';
import { CameraSidebar } from './components/monitoring/CameraSidebar';
import { CameraTile } from './components/monitoring/CameraTile';
import { SlideshowBar } from './components/monitoring/SlideshowBar';
import { EmptyState } from './components/monitoring/EmptyState';
import { LayoutSelector } from './components/layouts/LayoutSelector';
import { SelectCamerasDrawer } from './components/cameras/SelectCamerasDrawer';
import { SlideshowSettingsDrawer } from './components/slideshow/SlideshowSettingsDrawer';
import { CameraManagementView } from './components/cameras/CameraManagementView';
import { AddCameraModal } from './components/cameras/AddCameraModal';
import { BulkImportModal } from './components/cameras/BulkImportModal';
import { CustomLayoutBuilder } from './components/layouts/CustomLayoutBuilder';
import { SavedViewsPage } from './components/layouts/SavedViewsPage';
import { SettingsModal } from './components/settings/SettingsModal';
import { ToastContainer } from './components/common/ToastContainer';
import { KeyboardShortcutsModal } from './components/common/KeyboardShortcutsModal';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import type { Camera } from './types';

export function App() {
  const qc = useQueryClient();
  useCameraStatusWS();

  const {
    activeTab,
    demoMode,
    demoCameraCount,
    layoutCount,
    layoutEngine,
    activeCustomLayout,
    activeGroupFilter,
    setActiveGroupFilter,
    selectedCameraIds,
    setSelectedCameraIds,
    pinnedCameraIds,
    togglePinCamera,
    focusedCameraId,
    setFocusedCameraId,
    expandedCameraId,
    setExpandedCameraId,
    tileGap,
    sidebarOpen,
    setSidebarOpen,
    fullscreenMode,
    setFullscreenMode,
    controlsHidden,
    layoutSelectorOpen,
    setLayoutSelectorOpen,
    selectCamerasOpen,
    setSelectCamerasOpen,
    slideshowSettingsOpen,
    setSlideshowSettingsOpen,
    setEditingCamera,
    slideshow,
    updateSlideshow,
    statusOverrides,
    addToast,
  } = useAppStore();

  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [customOrder, setCustomOrder] = useState<number[]>([]);

  // Queries
  const realCamerasQ = useQuery({
    queryKey: ['cameras'],
    queryFn: () => api.listCameras(),
    refetchInterval: 30000,
    enabled: !demoMode,
  });

  const demoCamerasQ = useQuery({
    queryKey: ['demo-cameras', demoCameraCount],
    queryFn: () => api.getDemoCameras(demoCameraCount),
    enabled: demoMode,
  });

  const groupsQ = useQuery({
    queryKey: ['groups'],
    queryFn: () => api.listGroups(),
  });

  const viewsQ = useQuery({
    queryKey: ['views'],
    queryFn: () => api.listViews(),
  });

  const allCameras: Camera[] = useMemo(() => {
    if (demoMode) return demoCamerasQ.data?.cameras || [];
    return realCamerasQ.data || [];
  }, [demoMode, demoCamerasQ.data, realCamerasQ.data]);

  const groups = groupsQ.data || [];
  const savedViews = viewsQ.data || [];

  const refreshCameras = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['cameras'] });
    qc.invalidateQueries({ queryKey: ['groups'] });
  }, [qc]);

  const onlineCount = useMemo(
    () =>
      allCameras.filter((c) => {
        const st = c.is_demo ? c.status : statusOverrides[c.id]?.status || c.status;
        return st === 'online';
      }).length,
    [allCameras, statusOverrides]
  );

  // Ordered & filtered camera pool
  const poolCameras = useMemo(() => {
    let base = allCameras;
    if (activeGroupFilter !== 'all') {
      base = base.filter((c) => (c.group_name || 'Ungrouped') === activeGroupFilter);
    }
    if (selectedCameraIds.length > 0) {
      base = base.filter((c) => selectedCameraIds.includes(c.id));
    }
    if (customOrder.length > 0) {
      const rank = new Map(customOrder.map((id, i) => [id, i]));
      base = [...base].sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
    }
    return base;
  }, [allCameras, activeGroupFilter, selectedCameraIds, customOrder]);

  // Compute slideshow slides
  const perScreen = slideshow.enabled
    ? Math.max(1, slideshow.camerasPerScreen)
    : layoutCount === 0
    ? Math.max(1, poolCameras.length)
    : layoutCount;

  const totalSlides = useMemo(() => {
    const src =
      slideshow.enabled && slideshow.skipOffline
        ? poolCameras.filter((c) => (c.is_demo ? c.status : statusOverrides[c.id]?.status || c.status) === 'online')
        : poolCameras;
    if (src.length === 0) return 1;
    if (slideshow.mode === 'pinned') {
      const pinned = slideshow.pinnedCameraIds.filter((id) => src.some((c) => c.id === id));
      const rotatingSlots = Math.max(1, perScreen - pinned.length);
      const rotatingPool = src.filter((c) => !pinned.includes(c.id));
      return Math.max(1, Math.ceil(rotatingPool.length / rotatingSlots));
    }
    return Math.max(1, Math.ceil(src.length / perScreen));
  }, [poolCameras, slideshow, perScreen, statusOverrides]);

  const displayedCameras = useMemo(() => {
    if (expandedCameraId !== null) {
      const exp = allCameras.find((c) => c.id === expandedCameraId);
      if (exp) return [exp];
    }
    if (activeCustomLayout && !slideshow.enabled) {
      return activeCustomLayout.tiles
        .map((t) => allCameras.find((c) => c.id === t.cameraId))
        .filter((c): c is Camera => Boolean(c));
    }
    const src =
      slideshow.enabled && slideshow.skipOffline
        ? poolCameras.filter((c) => (c.is_demo ? c.status : statusOverrides[c.id]?.status || c.status) === 'online')
        : poolCameras;

    if (!slideshow.enabled) {
      if (layoutCount === 0) return src;
      return src.slice(0, layoutCount);
    }

    const slideIdx = slideshow.currentSlide % Math.max(1, totalSlides);
    if (slideshow.mode === 'single') {
      return src.length ? [src[slideIdx % src.length]] : [];
    }
    if (slideshow.mode === 'pinned') {
      const pinnedCams = src.filter((c) => slideshow.pinnedCameraIds.includes(c.id));
      const rotatingPool = src.filter((c) => !slideshow.pinnedCameraIds.includes(c.id));
      const slots = Math.max(0, perScreen - pinnedCams.length);
      const start = (slideIdx * Math.max(1, slots)) % Math.max(1, rotatingPool.length);
      return [...pinnedCams, ...rotatingPool.slice(start, start + slots)];
    }
    if (slideshow.mode === 'sliding') {
      const step = Math.max(1, slideshow.slideStep);
      const start = (slideIdx * step) % Math.max(1, src.length);
      const out: Camera[] = [];
      for (let i = 0; i < Math.min(perScreen, src.length); i++) {
        out.push(src[(start + i) % src.length]);
      }
      return out;
    }
    const start = slideIdx * perScreen;
    return src.slice(start, start + perScreen);
  }, [
    allCameras,
    poolCameras,
    expandedCameraId,
    activeCustomLayout,
    slideshow,
    layoutCount,
    totalSlides,
    perScreen,
    statusOverrides,
  ]);

  const nextSlide = useCallback(() => {
    updateSlideshow({
      currentSlide: (slideshow.currentSlide + 1) % Math.max(1, totalSlides),
      remainingSeconds: slideshow.intervalSeconds,
    });
  }, [slideshow.currentSlide, slideshow.intervalSeconds, totalSlides, updateSlideshow]);

  const prevSlide = useCallback(() => {
    updateSlideshow({
      currentSlide: (slideshow.currentSlide - 1 + Math.max(1, totalSlides)) % Math.max(1, totalSlides),
      remainingSeconds: slideshow.intervalSeconds,
    });
  }, [slideshow.currentSlide, slideshow.intervalSeconds, totalSlides, updateSlideshow]);

  // Slideshow countdown timer
  useEffect(() => {
    if (!slideshow.enabled || slideshow.paused || expandedCameraId !== null) return;
    const id = window.setInterval(() => {
      const st = useAppStore.getState().slideshow;
      if (st.remainingSeconds <= 1) {
        updateSlideshow({
          currentSlide: (st.currentSlide + 1) % Math.max(1, totalSlides),
          remainingSeconds: st.intervalSeconds,
        });
      } else {
        updateSlideshow({ remainingSeconds: st.remainingSeconds - 1 });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [slideshow.enabled, slideshow.paused, expandedCameraId, totalSlides, updateSlideshow]);

  useKeyboardShortcuts({ onNextSlide: nextSlide, onPrevSlide: prevSlide });

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setFullscreenMode(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setFullscreenMode(false);
    }
  };

  const handleSwap = (fromId: number, toId: number) => {
    if (fromId === toId) return;
    const ids = poolCameras.map((c) => c.id);
    const i = ids.indexOf(fromId);
    const j = ids.indexOf(toId);
    if (i === -1 || j === -1) return;
    const copy = [...ids];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setCustomOrder(copy);
  };

  const gridTemplate = useMemo(() => {
    if (expandedCameraId !== null) return computeGridTemplate(1, 'equal');
    if (activeCustomLayout && !slideshow.enabled) {
      return {
        rows: activeCustomLayout.rows,
        cols: activeCustomLayout.cols,
        tiles: activeCustomLayout.tiles
          .filter((t) => t.cameraId != null)
          .map((t) => ({ row: t.row, col: t.col, rowSpan: t.rowSpan, colSpan: t.colSpan })),
      };
    }
    return computeGridTemplate(Math.max(1, displayedCameras.length), layoutEngine);
  }, [expandedCameraId, activeCustomLayout, slideshow.enabled, displayedCameras.length, layoutEngine]);

  const groupNames = useMemo(
    () => Array.from(new Set(allCameras.map((c) => c.group_name || 'Ungrouped'))),
    [allCameras]
  );

  const layoutLabel =
    activeCustomLayout && !slideshow.enabled
      ? activeCustomLayout.name
      : layoutCount === 0
      ? 'All'
      : `${layoutCount}-View`;

  return (
    <ErrorBoundary>
      <div className="w-screen h-screen flex flex-col overflow-hidden bg-[#080C12] text-[#F1F5F9]">
        {/* Top Navigation Bar */}
        {!fullscreenMode && !controlsHidden && (
          <TopNavigation onlineCount={onlineCount} totalCount={allCameras.length} />
        )}

        {/* Active Page Body */}
        {activeTab === 'live' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Compact Sub-Toolbar (matches Screenshot 1 exactly) */}
            {!fullscreenMode && !controlsHidden && (
              <div className="h-[46px] shrink-0 bg-[#0A0F17] border-b border-[#1A2430] px-4 flex items-center justify-between gap-4 z-30">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    title="Toggle camera sidebar (B)"
                    className={`p-1.5 rounded-md transition-colors ${
                      sidebarOpen
                        ? 'bg-[#17212D] text-white'
                        : 'text-[#CBD5E1] hover:text-white hover:bg-[#111923]'
                    }`}
                  >
                    <Menu className="w-[18px] h-[18px]" />
                  </button>

                  <div className="relative">
                    <select
                      value={activeGroupFilter}
                      onChange={(e) => setActiveGroupFilter(e.target.value)}
                      className="appearance-none bg-transparent hover:bg-[#111923] rounded-md pl-2 pr-7 py-1 text-[14px] font-medium text-[#E2E8F0] focus:outline-none cursor-pointer"
                    >
                      <option value="all" className="bg-[#0D131C]">
                        All Campus
                      </option>
                      {groupNames.map((g) => (
                        <option key={g} value={g} className="bg-[#0D131C]">
                          {g}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none w-4 h-4 text-[#94A3B8] absolute right-1.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setSelectCamerasOpen(!selectCamerasOpen)}
                    className={`px-3.5 py-[6px] rounded-[7px] text-[13px] font-medium border transition-colors ${
                      selectCamerasOpen
                        ? 'bg-[#1E7CF5] border-[#1E7CF5] text-white'
                        : 'bg-[#0D131C] border-[#25303D] text-[#E2E8F0] hover:bg-[#17212D]'
                    }`}
                  >
                    Select Cameras
                  </button>

                  <button
                    onClick={() => setLayoutSelectorOpen(!layoutSelectorOpen)}
                    className={`inline-flex items-center gap-2 px-3.5 py-[6px] rounded-[7px] text-[13px] font-medium border transition-colors ${
                      layoutSelectorOpen
                        ? 'bg-[#1E7CF5] border-[#1E7CF5] text-white'
                        : 'bg-[#0D131C] border-[#25303D] text-[#E2E8F0] hover:bg-[#17212D]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    {layoutLabel}
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                  </button>

                  <button
                    onClick={() => setSlideshowSettingsOpen(!slideshowSettingsOpen)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-[6px] rounded-[7px] text-[13px] font-medium border transition-colors ${
                      slideshow.enabled || slideshowSettingsOpen
                        ? 'bg-[#1E7CF5] border-[#1E7CF5] text-white'
                        : 'bg-[#0D131C] border-[#25303D] text-[#E2E8F0] hover:bg-[#17212D]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Slideshow
                  </button>

                  <button
                    onClick={toggleFullscreen}
                    title="Fullscreen (F)"
                    className="p-[7px] rounded-[7px] bg-[#0D131C] border border-[#25303D] text-[#E2E8F0] hover:bg-[#17212D] transition-colors"
                  >
                    {fullscreenMode ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Main Area: Sidebar + Live Camera Grid */}
            <div className="flex-1 flex overflow-hidden relative">
              <CameraSidebar
                cameras={allCameras}
                onOpenCamera={(cam) => setExpandedCameraId(cam.id)}
              />

              <main className="flex-1 overflow-hidden p-1.5 bg-[#080C12]">
                {allCameras.length === 0 ? (
                  <EmptyState />
                ) : (
                  <div
                    className="w-full h-full grid"
                    style={{
                      gridTemplateRows: `repeat(${gridTemplate.rows}, minmax(0, 1fr))`,
                      gridTemplateColumns: `repeat(${gridTemplate.cols}, minmax(0, 1fr))`,
                      gap: `${tileGap}px`,
                    }}
                  >
                    {displayedCameras.map((cam, idx) => {
                      const pos = gridTemplate.tiles[idx] || {
                        row: Math.floor(idx / gridTemplate.cols),
                        col: idx % gridTemplate.cols,
                        rowSpan: 1,
                        colSpan: 1,
                      };
                      const isFocused =
                        focusedCameraId === cam.id || (focusedCameraId === null && idx === 0);
                      return (
                        <CameraTile
                          key={cam.id}
                          camera={cam}
                          isFocused={isFocused}
                          isExpanded={expandedCameraId === cam.id}
                          isPinned={pinnedCameraIds.includes(cam.id)}
                          profile={pos.colSpan >= 6 || pos.rowSpan >= 2 ? 'main' : 'sub'}
                          gridStyle={{
                            gridRow: `${pos.row + 1} / span ${pos.rowSpan}`,
                            gridColumn: `${pos.col + 1} / span ${pos.colSpan}`,
                          }}
                          onFocus={() => setFocusedCameraId(cam.id)}
                          onDoubleClick={() =>
                            setExpandedCameraId(expandedCameraId === cam.id ? null : cam.id)
                          }
                          onTogglePin={() => togglePinCamera(cam.id)}
                          onRemoveFromView={() => {
                            const next = (
                              selectedCameraIds.length > 0
                                ? selectedCameraIds
                                : allCameras.map((c) => c.id)
                            ).filter((id) => id !== cam.id);
                            setSelectedCameraIds(next);
                          }}
                          onReconnect={async () => {
                            if (cam.is_demo) return;
                            try {
                              await api.reconnectCamera(cam.id);
                              addToast({
                                type: 'info',
                                title: 'Reconnecting',
                                description: cam.camera_name,
                              });
                            } catch (err: any) {
                              addToast({
                                type: 'error',
                                title: 'Reconnect failed',
                                description: err?.message,
                              });
                            }
                          }}
                          onEdit={() => setEditingCamera(cam)}
                          onDragStart={() => setDraggedId(cam.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (draggedId !== null) handleSwap(draggedId, cam.id);
                            setDraggedId(null);
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </main>
            </div>

            {/* Bottom Slideshow Bar */}
            {!controlsHidden && (
              <SlideshowBar totalSlides={totalSlides} onPrev={prevSlide} onNext={nextSlide} />
            )}
          </div>
        )}

        {activeTab === 'cameras' && (
          <CameraManagementView
            cameras={allCameras}
            groups={groups}
            onRefresh={refreshCameras}
          />
        )}

        {activeTab === 'views' && (
          <SavedViewsPage
            views={savedViews}
            onRefresh={() => qc.invalidateQueries({ queryKey: ['views'] })}
          />
        )}

        {activeTab === 'builder' && (
          <CustomLayoutBuilder
            cameras={allCameras}
            onSavedView={() => qc.invalidateQueries({ queryKey: ['views'] })}
          />
        )}

        {/* Floating Panels, Drawers & Modals */}
        <LayoutSelector />
        <SelectCamerasDrawer cameras={allCameras} />
        <SlideshowSettingsDrawer cameras={allCameras} />
        <AddCameraModal groups={groups} onSaved={refreshCameras} />
        <BulkImportModal groups={groups} onImported={refreshCameras} />
        <SettingsModal
          groups={groups}
          onGroupsChanged={() => qc.invalidateQueries({ queryKey: ['groups'] })}
        />
        <KeyboardShortcutsModal />
        <ToastContainer />
      </div>
    </ErrorBoundary>
  );
}

export default App;
