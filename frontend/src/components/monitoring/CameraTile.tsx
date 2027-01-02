import React, { useState } from 'react';
import {
  Pin,
  Maximize2,
  Minimize2,
  MoreVertical,
  RefreshCw,
  VideoOff,
  ZoomIn,
  RotateCcw,
  Pencil,
  Trash2,
  Info,
} from 'lucide-react';
import type { Camera } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { useClock } from '../../hooks/useClock';
import { CameraStreamPlayer } from './CameraStreamPlayer';

interface Props {
  camera: Camera;
  isFocused: boolean;
  isExpanded: boolean;
  isPinned: boolean;
  profile?: 'main' | 'sub';
  gridStyle?: React.CSSProperties;
  onFocus: () => void;
  onDoubleClick: () => void;
  onTogglePin: () => void;
  onRemoveFromView: () => void;
  onReconnect: () => void;
  onEdit: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

export const CameraTile: React.FC<Props> = ({
  camera,
  isFocused,
  isExpanded,
  isPinned,
  profile = 'sub',
  gridStyle,
  onFocus,
  onDoubleClick,
  onTogglePin,
  onRemoveFromView,
  onReconnect,
  onEdit,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const {
    fitMode,
    tileRadius,
    showCameraNames,
    showIpAddresses,
    showTimestamps,
    showLiveIndicators,
    showResolution,
    showFps,
    statusOverrides,
  } = useAppStore();

  const { time } = useClock();
  const [menuOpen, setMenuOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });

  const override = statusOverrides[camera.id];
  const effectiveStatus = camera.is_demo ? camera.status : override?.status || camera.status;
  const retryIn = override?.retry_in_seconds ?? camera.retry_in_seconds;

  const [playback,setPlayback]=React.useState<'playing'|'connecting'|'error'>('connecting');
  const isOnline = effectiveStatus === 'online';
  const statusDotColor =
    playback==='error'?'bg-red-500':effectiveStatus === 'online' && playback==='connecting'?'bg-cv-connecting animate-pulse':effectiveStatus === 'online'
      ? 'bg-cv-online'
      : effectiveStatus === 'connecting' || effectiveStatus === 'reconnecting'
      ? 'bg-cv-connecting animate-pulse'
      : effectiveStatus === 'disabled'
      ? 'bg-cv-muted'
      : 'bg-cv-offline';

  const handleWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && zoom === 1) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((z) => {
      const next = Math.max(1, Math.min(5, z + delta));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  return (
    <div
      style={{ ...gridStyle, borderRadius: `${tileRadius}px` }}
      draggable={!isExpanded && zoom === 1}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={() => {
        onFocus();
        if (menuOpen) setMenuOpen(false);
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => {
        e.preventDefault();
        onFocus();
        setMenuOpen(true);
      }}
      onWheel={handleWheel}
      onMouseDown={(e) => {
        if (zoom > 1 && e.button === 0) {
          setDragging(true);
          setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }
      }}
      onMouseMove={(e) => {
        if (dragging && zoom > 1) {
          setPan({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
        }
      }}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => {
        setDragging(false);
      }}
      className={`feed-frame group relative overflow-hidden bg-cv-tile transition-colors duration-150 ${
        isFocused
          ? 'ring-2 ring-cv-accent border border-cv-accent'
          : 'border border-cv-border-subtle hover:border-[#7d5555]'
      }`}
    >
      {/* Video layer */}
      <div
        className="w-full h-full"
        style={
          zoom > 1
            ? {
                transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
                transformOrigin: 'center center',
              }
            : undefined
        }
      >
        {isOnline || camera.is_demo ? (
          <CameraStreamPlayer camera={camera} fitMode={fitMode} onStatusChange={setPlayback} profile={isExpanded ? 'main' : camera.preferred_profile==='main'||camera.preferred_profile==='sub'?camera.preferred_profile:profile} />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#0b090a] px-4 text-center">
            <div className="offline-glyph w-10 h-10 rounded-full bg-cv-surface2 border border-cv-border flex items-center justify-center mb-2.5">
              <VideoOff className="w-5 h-5 text-cv-offline" />
            </div>
            <div className="text-[13px] font-medium text-cv-text">{camera.camera_name}</div>
            <div className="text-[11px] font-mono text-cv-muted mt-0.5">{camera.ip_address}</div>
            <div className="text-[11px] text-cv-offline mt-1.5 font-medium capitalize">
              {effectiveStatus.replace('_', ' ')}
            </div>
            {retryIn ? (
              <div className="text-[10px] text-cv-muted mt-0.5 font-mono">
                Reconnecting in {retryIn}s
              </div>
            ) : null}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onReconnect();
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-md bg-cv-surface2 hover:bg-cv-elevated border border-cv-border text-cv-text transition-colors"
            >
              <RefreshCw className="w-3 h-3" /> Retry Connection
            </button>
          </div>
        )}
      </div>

      {/* Top overlay gradient */}
      <div className="cv-overlay-top pointer-events-none absolute inset-x-0 top-0 h-12" />

      {/* Top-left: live indicator + camera name */}
      {(showCameraNames || showLiveIndicators) && (
        <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-2 max-w-[75%]">
          {showLiveIndicators && (
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotColor} shadow-sm`} />
          )}
          {showCameraNames && (
            <span className="text-[13px] font-medium text-[#fff8f1] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              {camera.camera_name}
            </span>
          )}
        </div>
      )}

      {/* Top-right controls (visible on hover or when pinned/focused) */}
      <div
        className={`absolute top-2 right-2.5 flex items-center gap-1 transition-opacity duration-150 ${
          isFocused || isPinned || menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin();
          }}
          title={isPinned ? 'Unpin camera' : 'Pin camera'}
          className={`p-1.5 rounded-md backdrop-blur-sm transition-colors ${
            isPinned
              ? 'bg-[#bc2632]/90 text-white'
              : 'bg-[#171316]/70 hover:bg-cv-elevated text-cv-text border border-white/10'
          }`}
        >
          <Pin className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDoubleClick();
          }}
          title={isExpanded ? 'Exit expanded view' : 'Expand camera'}
          className="p-1.5 rounded-md bg-[#171316]/70 hover:bg-cv-elevated text-cv-text border border-white/10 backdrop-blur-sm transition-colors"
        >
          {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((v) => !v);
          }}
          title="More options"
          className="p-1.5 rounded-md bg-[#171316]/70 hover:bg-cv-elevated text-cv-text border border-white/10 backdrop-blur-sm transition-colors"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom overlay gradient */}
      <div className="cv-overlay-bottom pointer-events-none absolute inset-x-0 bottom-0 h-10" />

      {/* Bottom-left optional technical metadata */}
      {(showIpAddresses || showResolution || showFps || zoom > 1) && (
        <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-2 text-[10px] font-mono text-[#e9dad4]/90">
          {showIpAddresses && <span>{camera.ip_address}</span>}
          {showResolution && camera.resolution && <span>{camera.resolution}</span>}
          {showFps && camera.fps && <span>{camera.fps} fps</span>}
          {zoom > 1 && <span className="bg-[#bc2632]/80 text-white px-1.5 py-0.5 rounded">{zoom.toFixed(1)}×</span>}
        </div>
      )}

      {/* Bottom-right timestamp */}
      {showTimestamps && isOnline && (
        <div className="pointer-events-none absolute bottom-2 right-3 text-[11px] font-mono font-medium text-[#fff8f1]/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {time}
        </div>
      )}

      {/* Context Menu */}
      {menuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-10 right-2.5 z-30 w-48 bg-cv-surface border border-cv-border rounded-lg shadow-2xl py-1 text-[12px] text-[#f5e9e2]"
        >
          <button
            onClick={() => {
              onDoubleClick();
              setMenuOpen(false);
            }}
            className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left"
          >
            <Maximize2 className="w-3.5 h-3.5 text-cv-text-secondary" />
            {isExpanded ? 'Return to Grid' : 'Expand Camera'}
          </button>
          <button
            onClick={() => {
              onTogglePin();
              setMenuOpen(false);
            }}
            className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left"
          >
            <Pin className="w-3.5 h-3.5 text-cv-text-secondary" />
            {isPinned ? 'Unpin Camera' : 'Pin Camera'}
          </button>
          <button
            onClick={() => {
              setZoom((z) => Math.min(5, z + 0.5));
              setMenuOpen(false);
            }}
            className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left"
          >
            <ZoomIn className="w-3.5 h-3.5 text-cv-text-secondary" />
            Digital Zoom (+50%)
          </button>
          {zoom > 1 && (
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
                setMenuOpen(false);
              }}
              className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cv-text-secondary" />
              Reset Zoom
            </button>
          )}
          <div className="my-1 border-t border-cv-border-subtle" />
          <button
            onClick={() => {
              onReconnect();
              setMenuOpen(false);
            }}
            className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cv-text-secondary" />
            Reconnect Stream
          </button>
          {!camera.is_demo && (
            <button
              onClick={() => {
                onEdit();
                setMenuOpen(false);
              }}
              className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left"
            >
              <Pencil className="w-3.5 h-3.5 text-cv-text-secondary" />
              Edit Camera
            </button>
          )}
          <button
            onClick={() => {
              setMenuOpen(false);
            }}
            className="w-full px-3 py-1.5 hover:bg-cv-elevated flex items-center gap-2 text-left text-cv-text-secondary"
          >
            <Info className="w-3.5 h-3.5" />
            {camera.ip_address}
          </button>
          <div className="my-1 border-t border-cv-border-subtle" />
          <button
            onClick={() => {
              onRemoveFromView();
              setMenuOpen(false);
            }}
            className="w-full px-3 py-1.5 hover:bg-[#ff736b]/15 text-cv-offline flex items-center gap-2 text-left"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove from View
          </button>
        </div>
      )}
    </div>
  );
};
