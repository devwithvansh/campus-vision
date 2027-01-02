import {flushSync} from 'react-dom';
import {sequence} from './utils/rotation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Menu,
  ChevronDown,
  LayoutGrid,
  Play,
} from 'lucide-react';
import { api } from './services/api';
import { useAppStore } from './stores/useAppStore';
import { useCameraStatusWS } from './hooks/useCameraStatusWS';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { computeGridTemplate } from './utils/layoutEngine';
import { TopNavigation, CommandFooter } from './components/monitoring/TopNavigation';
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
import { LoginOverlay } from './components/auth/LoginOverlay';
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
  const [authGate, setAuthGate] = useState<{ checked: boolean; required: boolean; setupNeeded: boolean; user: { username: string; role: string } | null }>({
    checked: false,
    required: false,
    setupNeeded: false,
    user: null,
  });

  useEffect(() => {
    api
      .authStatus()
      .then((s) =>
        setAuthGate({
          checked: true,
          required: s.require_login,
          setupNeeded: s.setup_needed,
          user: s.user,
        })
      )
      .catch(() =>
        setAuthGate({ checked: true, required: false, setupNeeded: false, user: null })
      );
  }, []);

  useEffect(() => {
    const sync = () => setFullscreenMode(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [setFullscreenMode]);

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

  const source = allCameras.filter(c=>{
    if(slideshow.source==='selected' && selectedCameraIds.length && !selectedCameraIds.includes(c.id)) return false;
    if(slideshow.source==='group' && activeGroupFilter!=='all' && (c.group_name||'Ungrouped')!==activeGroupFilter) return false;
    return !slideshow.skipOffline || (c.is_demo?c.status:statusOverrides[c.id]?.status||c.status)==='online';
  });
  const signature=JSON.stringify([source.map(c=>c.id),savedViews,slideshow.mode,slideshow.camerasPerScreen,slideshow.slideStep,slideshow.intervalSeconds,slideshow.pinnedCameraIds,slideshow.playlist,slideshow.enabled]);
  const slides=useMemo(()=>slideshow.enabled?sequence(source,slideshow,savedViews):[],[signature]);
  const totalSlides=Math.max(1,slides.length);
  const current=slides[slideshow.currentSlide%totalSlides];
  const activeGeometry=slideshow.enabled?current?.view?.layout_configuration:activeCustomLayout;
  const expanded=allCameras.find(c=>c.id===expandedCameraId);
  const displayedCameras: Camera[]=expanded?[expanded]:slideshow.enabled?(current?.cameras||[]):
    activeCustomLayout?activeCustomLayout.tiles.map(t=>allCameras.find(c=>c.id===t.cameraId)).filter((c):c is Camera=>!!c):
    poolCameras.slice(0,layoutCount||poolCameras.length);
  useEffect(()=>{
    if(current) updateSlideshow({remainingSeconds:current.duration});
  },[slideshow.currentSlide,current?.duration]);
  useEffect(()=>{
    if(location.search==='?webcam=1'){
      useAppStore.getState().setAddCameraModalOpen(true);
    }
  },[]);
  useEffect(()=>{
    let cancelled=false,off=()=>{},timer=0;
    const keys=['layoutCount','layoutEngine','tileGap','fitMode','sidebarOpen','showCameraNames','showIpAddresses','showTimestamps','showLiveIndicators','showResolution','showFps','theme','activeCustomLayout','selectedCameraIds','activeGroupFilter','pinnedCameraIds'] as const;
    Promise.all([api.getSettings(),api.listViews()]).then(([settings,views])=>{
      if(cancelled)return;
      const prefs=JSON.parse(settings.monitoring||'{}');
      const picked=Object.fromEntries(keys.filter(k=>k in prefs).map(k=>[k,prefs[k]]));
      const preferred=views.find(v=>v.is_default);
      if(preferred?.layout_configuration.tiles) picked.activeCustomLayout={...preferred.layout_configuration,name:preferred.view_name,snapToGrid:true};
      if(!useAppStore.getState().demoMode) useAppStore.setState(picked);
      document.documentElement.setAttribute('data-theme',prefs.theme==='true-black'?'true-black':'');
      let last=JSON.stringify(picked);
      off=useAppStore.subscribe(st=>{
        if(st.demoMode || st.addCameraModalOpen)return;
        const next=Object.fromEntries(keys.map(k=>[k,st[k]]));
        if(JSON.stringify(next)===last)return;
        last=JSON.stringify(next);
        clearTimeout(timer);
        timer=window.setTimeout(()=>api.updateSettings({monitoring:next}).catch(()=>addToast({type:'error',title:'Settings could not be saved'})),350);
      });
    }).catch(()=>addToast({type:'error',title:'Cannot restore settings'}));
    return ()=>{cancelled=true;off();clearTimeout(timer)};
  },[]);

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
        if(!st.loop && st.currentSlide>=totalSlides-1){updateSlideshow({paused:true});return;}
        const advance=()=>updateSlideshow({
          currentSlide: (st.currentSlide + 1) % Math.max(1, totalSlides),
          remainingSeconds: st.intervalSeconds,
        });
        if(st.transition==='crossfade' && document.startViewTransition && !document.hidden){
          document.startViewTransition(()=>flushSync(advance));
        }else advance();
      } else {
        updateSlideshow({ remainingSeconds: st.remainingSeconds - 1 });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [slideshow.enabled, slideshow.paused, expandedCameraId, totalSlides, updateSlideshow]);

  const toggleFullscreen = async () => {
    // Wait for fullscreenchange before hiding the controls. A rejected
    // request must leave the operator with a working navigation bar.
    if (!document.fullscreenEnabled) {
      setFullscreenMode(!fullscreenMode);
      return;
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setFullscreenMode(Boolean(document.fullscreenElement));
    }
  };

  useKeyboardShortcuts({ onNextSlide: nextSlide, onPrevSlide: prevSlide, toggleFullscreen });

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
    if (activeGeometry?.tiles) {
      return {
        rows: activeGeometry.rows,
        cols: activeGeometry.cols,
        tiles: displayedCameras.map(cam=>activeGeometry.tiles.find((t:any)=>t.cameraId===cam.id)),
      };
    }
    return computeGridTemplate(Math.max(1, displayedCameras.length), slideshow.enabled && slideshow.mode==="primary"?"focus":layoutEngine);
  }, [expandedCameraId, activeGeometry, slideshow.enabled, slideshow.mode, displayedCameras, layoutEngine]);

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
      {authGate.checked && authGate.required && !authGate.user ? (
        <LoginOverlay
          setupNeeded={authGate.setupNeeded}
          onAuthenticated={(user) =>
            setAuthGate((g) => ({ ...g, setupNeeded: false, user }))
          }
        />
      ) : null}
      <div className="command-app w-screen h-screen flex flex-col overflow-hidden bg-cv-bg text-cv-text">
        {/* Top Navigation Bar */}
        {!fullscreenMode && !controlsHidden && (
          <TopNavigation onFullscreen={toggleFullscreen} onlineCount={onlineCount} totalCount={allCameras.length} />
        )}

        {/* Active Page Body */}
        {activeTab === 'live' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Live view controls */}
            {!fullscreenMode && !controlsHidden && (
              <div className="live-tools h-[46px] shrink-0 bg-[#22191b] border-b border-cv-border-subtle px-4 flex items-center justify-between gap-4 z-30">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    title="Toggle camera sidebar (B)"
                    className={`p-1.5 rounded-md transition-colors ${
                      sidebarOpen
                        ? 'bg-cv-elevated text-white'
                        : 'text-[#e9dad4] hover:text-white hover:bg-cv-surface2'
                    }`}
                  >
                    <Menu className="w-[18px] h-[18px]" />
                  </button>

                  <div className="relative">
                    <select
                      value={activeGroupFilter}
                      onChange={(e) => setActiveGroupFilter(e.target.value)}
                      className="appearance-none bg-transparent hover:bg-cv-surface2 rounded-md pl-2 pr-7 py-1 text-[14px] font-medium text-[#f5e9e2] focus:outline-none cursor-pointer"
                    >
                      <option value="all" className="bg-cv-surface">
                        All Campus
                      </option>
                      {groupNames.map((g) => (
                        <option key={g} value={g} className="bg-cv-surface">
                          {g}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-1.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setSelectCamerasOpen(!selectCamerasOpen)}
                    className={`px-3.5 py-[6px] rounded-[7px] text-[13px] font-medium border transition-colors ${
                      selectCamerasOpen
                        ? 'bg-cv-accent border-cv-accent text-white'
                        : 'bg-cv-surface border-cv-border text-[#f5e9e2] hover:bg-cv-elevated'
                    }`}
                  >
                    Select Cameras
                  </button>

                  <button
                    onClick={() => setLayoutSelectorOpen(!layoutSelectorOpen)}
                    className={`inline-flex items-center gap-2 px-3.5 py-[6px] rounded-[7px] text-[13px] font-medium border transition-colors ${
                      layoutSelectorOpen
                        ? 'bg-cv-accent border-cv-accent text-white'
                        : 'bg-cv-surface border-cv-border text-[#f5e9e2] hover:bg-cv-elevated'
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
                        ? 'bg-cv-accent border-cv-accent text-white'
                        : 'bg-cv-surface border-cv-border text-[#f5e9e2] hover:bg-cv-elevated'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Slideshow
                  </button>

                </div>
              </div>
            )}

            {/* Main Area: Sidebar + Live Camera Grid */}
            <div className="flex-1 flex overflow-hidden relative">
              {!fullscreenMode && <CameraSidebar
                cameras={allCameras}
                onOpenCamera={(cam) => setExpandedCameraId(cam.id)}
              />}

              <main className="flex-1 overflow-hidden p-1.5 bg-cv-bg">
                {allCameras.length === 0 ? (
                  <EmptyState />
                ) : !displayedCameras.length ? <div className="p-8 text-center">No available cameras in this view. Check the source and offline filter.</div> : (
                  <div
                    className="w-full h-full grid"
                    style={{
                      gridTemplateRows: `repeat(${gridTemplate.rows}, minmax(0, 1fr))`,
                      gridTemplateColumns: `repeat(${gridTemplate.cols}, minmax(0, 1fr))`,
                      gap: `${activeGeometry?.gap??tileGap}px`,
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
                            animation: slideshow.enabled&&slideshow.transition==="fade"?"cv-enter .28s ease-out":undefined,
                            gridRow: `${pos.row + 1} / span ${pos.rowSpan}`,
                            gridColumn: `${pos.col + 1} / span ${pos.colSpan}`,
                          }}
                          onFocus={() => {setFocusedCameraId(cam.id); if(slideshow.enabled&&slideshow.pauseOnInteraction)updateSlideshow({paused:true})}}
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

        {!controlsHidden && !fullscreenMode && <CommandFooter user={authGate.user?.username} demo={demoMode} />}

        {/* Floating Panels, Drawers & Modals */}
        <LayoutSelector />
        <SelectCamerasDrawer cameras={allCameras} />
        <SlideshowSettingsDrawer cameras={allCameras} views={savedViews} />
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
