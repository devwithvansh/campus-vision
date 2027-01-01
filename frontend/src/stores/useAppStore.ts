import { create } from 'zustand';
import type {
  ActiveTab,
  Camera,
  CustomLayoutConfig,
  FitMode,
  LayoutFitEngine,
  SlideshowConfig,
} from '../types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

interface AppState {
  // Navigation
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;

  // Demo mode (isolated from production DB)
  demoMode: boolean;
  demoCameraCount: number;
  setDemoMode: (enabled: boolean, count?: number) => void;

  // Layout & Grid
  layoutCount: number; // 0 = All cameras, otherwise exact count
  layoutEngine: LayoutFitEngine;
  activeCustomLayout: CustomLayoutConfig | null;
  activeGroupFilter: string; // 'all' or group_name
  selectedCameraIds: number[];
  pinnedCameraIds: number[];
  focusedCameraId: number | null;
  expandedCameraId: number | null;
  tileGap: number;
  tileRadius: number;
  fitMode: FitMode;
  sidebarOpen: boolean;
  fullscreenMode: boolean;
  controlsHidden: boolean;

  setLayoutCount: (count: number) => void;
  setLayoutEngine: (engine: LayoutFitEngine) => void;
  setActiveCustomLayout: (layout: CustomLayoutConfig | null) => void;
  setActiveGroupFilter: (group: string) => void;
  setSelectedCameraIds: (ids: number[]) => void;
  toggleSelectedCamera: (id: number) => void;
  togglePinCamera: (id: number) => void;
  setFocusedCameraId: (id: number | null) => void;
  setExpandedCameraId: (id: number | null) => void;
  setTileGap: (gap: number) => void;
  setFitMode: (mode: FitMode) => void;
  setSidebarOpen: (open: boolean) => void;
  setFullscreenMode: (fs: boolean) => void;
  setControlsHidden: (hidden: boolean) => void;

  // Overlays & appearance settings
  showCameraNames: boolean;
  showIpAddresses: boolean;
  showTimestamps: boolean;
  showLiveIndicators: boolean;
  showResolution: boolean;
  showFps: boolean;
  theme: 'dark' | 'true-black';
  setOverlayOption: (key: string, value: any) => void;

  // Modals & Drawers
  addCameraModalOpen: boolean;
  editingCamera: Camera | null;
  bulkImportOpen: boolean;
  layoutSelectorOpen: boolean;
  selectCamerasOpen: boolean;
  slideshowSettingsOpen: boolean;
  settingsOpen: boolean;
  shortcutsOpen: boolean;

  setAddCameraModalOpen: (open: boolean) => void;
  setEditingCamera: (camera: Camera | null) => void;
  setBulkImportOpen: (open: boolean) => void;
  setLayoutSelectorOpen: (open: boolean) => void;
  setSelectCamerasOpen: (open: boolean) => void;
  setSlideshowSettingsOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;

  // Slideshow
  slideshow: SlideshowConfig;
  updateSlideshow: (patch: Partial<SlideshowConfig>) => void;
  startSlideshow: () => void;
  stopSlideshow: () => void;
  togglePauseSlideshow: () => void;

  // Toasts
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;

  // Real-time camera status overrides from WebSocket
  statusOverrides: Record<number, { status: Camera['status']; status_message?: string; retry_in_seconds?: number | null }>;
  setStatusOverride: (cameraId: number, patch: { status: Camera['status']; status_message?: string; retry_in_seconds?: number | null }) => void;
  setStatusOverridesBulk: (map: Record<number, { status: Camera['status']; status_message?: string; retry_in_seconds?: number | null }>) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'live',
  setActiveTab: (activeTab) => set({ activeTab }),

  demoMode: false,
  demoCameraCount: 24,
  setDemoMode: (demoMode, count) =>
    set((s) => ({
      demoMode,
      demoCameraCount: count ?? s.demoCameraCount,
      selectedCameraIds: [],
      expandedCameraId: null,
      focusedCameraId: null,
      pinnedCameraIds: [],
    })),

  layoutCount: 8,
  layoutEngine: 'focus',
  activeCustomLayout: null,
  activeGroupFilter: 'all',
  selectedCameraIds: [],
  pinnedCameraIds: [],
  focusedCameraId: null,
  expandedCameraId: null,
  tileGap: 6,
  tileRadius: 8,
  fitMode: 'fit',
  sidebarOpen: false,
  fullscreenMode: false,
  controlsHidden: false,

  setLayoutCount: (layoutCount) => set({ layoutCount, activeCustomLayout: null }),
  setLayoutEngine: (layoutEngine) => set({ layoutEngine }),
  setActiveCustomLayout: (activeCustomLayout) => set({ activeCustomLayout }),
  setActiveGroupFilter: (activeGroupFilter) => set({ activeGroupFilter }),
  setSelectedCameraIds: (selectedCameraIds) => set({ selectedCameraIds }),
  toggleSelectedCamera: (id) =>
    set((s) => ({
      selectedCameraIds: s.selectedCameraIds.includes(id)
        ? s.selectedCameraIds.filter((x) => x !== id)
        : [...s.selectedCameraIds, id],
    })),
  togglePinCamera: (id) =>
    set((s) => {
      const exists = s.pinnedCameraIds.includes(id);
      const next = exists ? s.pinnedCameraIds.filter((x) => x !== id) : [...s.pinnedCameraIds, id];
      return {
        pinnedCameraIds: next,
        slideshow: { ...s.slideshow, pinnedCameraIds: next },
      };
    }),
  setFocusedCameraId: (focusedCameraId) => set({ focusedCameraId }),
  setExpandedCameraId: (expandedCameraId) => set({ expandedCameraId }),
  setTileGap: (tileGap) => set({ tileGap }),
  setFitMode: (fitMode) => set({ fitMode }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setFullscreenMode: (fullscreenMode) => set({ fullscreenMode }),
  setControlsHidden: (controlsHidden) => set({ controlsHidden }),

  showCameraNames: true,
  showIpAddresses: false,
  showTimestamps: true,
  showLiveIndicators: true,
  showResolution: false,
  showFps: false,
  theme: 'dark',
  setOverlayOption: (key, value) => set({ [key]: value } as any),

  addCameraModalOpen: false,
  editingCamera: null,
  bulkImportOpen: false,
  layoutSelectorOpen: false,
  selectCamerasOpen: false,
  slideshowSettingsOpen: false,
  settingsOpen: false,
  shortcutsOpen: false,

  setAddCameraModalOpen: (addCameraModalOpen) => set({ addCameraModalOpen }),
  setEditingCamera: (editingCamera) => set({ editingCamera }),
  setBulkImportOpen: (bulkImportOpen) => set({ bulkImportOpen }),
  setLayoutSelectorOpen: (layoutSelectorOpen) =>
    set({
      layoutSelectorOpen,
      selectCamerasOpen: false,
      slideshowSettingsOpen: false,
    }),
  setSelectCamerasOpen: (selectCamerasOpen) =>
    set({
      selectCamerasOpen,
      layoutSelectorOpen: false,
      slideshowSettingsOpen: false,
    }),
  setSlideshowSettingsOpen: (slideshowSettingsOpen) =>
    set({
      slideshowSettingsOpen,
      layoutSelectorOpen: false,
      selectCamerasOpen: false,
    }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),

  slideshow: {
    enabled: false,
    paused: false,
    source: 'all',
    sourceGroupId: null,
    sourceViewId: null,
    camerasPerScreen: 8,
    mode: 'pinned',
    intervalSeconds: 15,
    slideStep: 1,
    transition: 'crossfade',
    pinnedCameraIds: [],
    skipOffline: true,
    pauseOnInteraction: true,
    loop: true,
    currentSlide: 0,
    remainingSeconds: 15,
  },
  updateSlideshow: (patch) =>
    set((s) => ({
      slideshow: { ...s.slideshow, ...patch },
    })),
  startSlideshow: () =>
    set((s) => ({
      slideshow: {
        ...s.slideshow,
        currentSlide: 0,
        enabled: true,
        paused: false,
        remainingSeconds: s.slideshow.intervalSeconds,
      },
      slideshowSettingsOpen: false,
    })),
  stopSlideshow: () =>
    set((s) => ({
      slideshow: {
        ...s.slideshow,
        enabled: false,
        paused: false,
        currentSlide: 0,
        remainingSeconds: s.slideshow.intervalSeconds,
      },
    })),
  togglePauseSlideshow: () =>
    set((s) => ({
      slideshow: { ...s.slideshow, paused: !s.slideshow.paused },
    })),

  toasts: [],
  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3800);
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  statusOverrides: {},
  setStatusOverride: (cameraId, patch) =>
    set((s) => ({
      statusOverrides: { ...s.statusOverrides, [cameraId]: patch },
    })),
  setStatusOverridesBulk: (map) =>
    set((s) => ({
      statusOverrides: { ...s.statusOverrides, ...map },
    })),
}));
