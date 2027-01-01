import { useEffect } from 'react';
import { useAppStore } from '../stores/useAppStore';

interface Options {
  onNextSlide?: () => void;
  onPrevSlide?: () => void;
}

export function useKeyboardShortcuts(opts?: Options) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const st = useAppStore.getState();
      const key = e.key;

      if (key === 'Escape') {
        if (st.expandedCameraId !== null) st.setExpandedCameraId(null);
        else if (st.addCameraModalOpen) st.setAddCameraModalOpen(false);
        else if (st.editingCamera) st.setEditingCamera(null);
        else if (st.layoutSelectorOpen) st.setLayoutSelectorOpen(false);
        else if (st.selectCamerasOpen) st.setSelectCamerasOpen(false);
        else if (st.slideshowSettingsOpen) st.setSlideshowSettingsOpen(false);
        else if (st.settingsOpen) st.setSettingsOpen(false);
        else if (st.shortcutsOpen) st.setShortcutsOpen(false);
        else if (st.fullscreenMode) st.setFullscreenMode(false);
        return;
      }

      if (st.addCameraModalOpen || st.editingCamera) return;

      const lower = key.toLowerCase();
      if (lower === 'f') {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
          st.setFullscreenMode(true);
        } else {
          document.exitFullscreen?.().catch(() => {});
          st.setFullscreenMode(false);
        }
      } else if (key === ' ') {
        if (st.slideshow.enabled) {
          e.preventDefault();
          st.togglePauseSlideshow();
        }
      } else if (key === 'ArrowRight' && opts?.onNextSlide) {
        opts.onNextSlide();
      } else if (key === 'ArrowLeft' && opts?.onPrevSlide) {
        opts.onPrevSlide();
      } else if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(key)) {
        st.setLayoutCount(Number(key));
      } else if (key === '0') {
        st.setLayoutCount(0);
      } else if (lower === 's') {
        st.setSlideshowSettingsOpen(!st.slideshowSettingsOpen);
      } else if (lower === 'l') {
        st.setLayoutSelectorOpen(!st.layoutSelectorOpen);
      } else if (lower === 'c') {
        st.setSelectCamerasOpen(!st.selectCamerasOpen);
      } else if (lower === 'a') {
        st.setAddCameraModalOpen(true);
      } else if (lower === 'b') {
        st.setSidebarOpen(!st.sidebarOpen);
      } else if (lower === 'h') {
        st.setControlsHidden(!st.controlsHidden);
      } else if (key === '?') {
        st.setShortcutsOpen(!st.shortcutsOpen);
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [opts]);
}
