import React from 'react';
import {
  BarChart3,
  SkipBack,
  SkipForward,
  Pause,
  Play,
  Square,
  ChevronDown,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

interface Props {
  totalSlides: number;
  onPrev: () => void;
  onNext: () => void;
}

const INTERVAL_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 120, 300];

export const SlideshowBar: React.FC<Props> = ({ totalSlides, onPrev, onNext }) => {
  const { slideshow, togglePauseSlideshow, stopSlideshow, updateSlideshow } = useAppStore();

  if (!slideshow.enabled) return null;

  const progressPct = Math.max(
    0,
    Math.min(
      100,
      ((slideshow.intervalSeconds - slideshow.remainingSeconds) /
        Math.max(1, slideshow.intervalSeconds)) *
        100
    )
  );
  const remStr = String(Math.max(0, Math.round(slideshow.remainingSeconds))).padStart(2, '0');

  return (
    <div className="playback-tools h-[52px] shrink-0 bg-cv-surface border-t border-cv-border-subtle px-5 flex items-center justify-between gap-4 z-30">
      {/* Left indicator */}
      <div className="flex items-center gap-2.5 text-[13px] font-medium text-[#f5e9e2] min-w-[160px]">
        <BarChart3 className="w-4 h-4 text-[#ff9485]" />
        <span>{slideshow.paused ? 'Slideshow paused' : 'Slideshow active'}</span>
      </div>

      {/* Center playback & progress */}
      <div className="flex items-center gap-4 flex-1 max-w-[680px] justify-center">
        <div className="flex items-center gap-3">
          <button
            onClick={onPrev}
            title="Previous slide"
            className="text-[#e9dad4] hover:text-white p-1 transition-colors"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>
          <button
            onClick={togglePauseSlideshow}
            title={slideshow.paused ? 'Resume' : 'Pause'}
            className="w-9 h-9 rounded-full bg-cv-accent hover:bg-cv-accent-hover text-white flex items-center justify-center shadow-md transition-colors"
          >
            {slideshow.paused ? (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            ) : (
              <Pause className="w-4 h-4 fill-current" />
            )}
          </button>
          <button
            onClick={onNext}
            title="Next slide"
            className="text-[#e9dad4] hover:text-white p-1 transition-colors"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        <div className="h-5 w-px bg-cv-border" />

        <span className="text-[12px] font-medium text-[#e9dad4] whitespace-nowrap font-mono">
          Slide {slideshow.currentSlide + 1} / {Math.max(1, totalSlides)}
        </span>

        <div className="flex-1 max-w-[240px] h-1.5 bg-cv-border rounded-full overflow-hidden">
          <div
            className="h-full bg-cv-accent rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <span className="text-[12px] font-mono text-[#e9dad4] w-8 text-right">{remStr}s</span>
      </div>

      {/* Right interval + Stop */}
      <div className="flex items-center gap-3 min-w-[200px] justify-end">
        <div className="relative">
          <select
            value={slideshow.intervalSeconds}
            onChange={(e) => {
              const sec = Number(e.target.value);
              updateSlideshow({ intervalSeconds: sec, remainingSeconds: sec });
            }}
            className="appearance-none bg-cv-surface2 border border-cv-border rounded-lg pl-3 pr-8 py-1.5 text-[12px] text-[#f5e9e2] focus:outline-none focus:border-cv-accent cursor-pointer"
          >
            {INTERVAL_OPTIONS.map((sec) => (
              <option key={sec} value={sec}>
                {sec < 60 ? `${sec}s interval` : `${sec / 60}m interval`}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>

        <button
          onClick={stopSlideshow}
          className="inline-flex items-center gap-1.5 bg-cv-surface2 hover:bg-cv-elevated border border-cv-border text-[#f5e9e2] text-[12px] font-medium px-3.5 py-1.5 rounded-lg transition-colors"
        >
          <Square className="w-3 h-3 fill-current" />
          Stop
        </button>
      </div>
    </div>
  );
};
