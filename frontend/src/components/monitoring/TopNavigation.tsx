import React from 'react';
import { Plus, Settings } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useAppStore } from '../../stores/useAppStore';
import { useClock } from '../../hooks/useClock';
import type { ActiveTab } from '../../types';

interface Props {
  onlineCount: number;
  totalCount: number;
}

export const TopNavigation: React.FC<Props> = ({ onlineCount, totalCount }) => {
  const {
    activeTab,
    setActiveTab,
    setAddCameraModalOpen,
    setSettingsOpen,
    demoMode,
  } = useAppStore();
  const { time, date } = useClock();

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'live', label: 'Live View' },
    { id: 'cameras', label: 'Cameras' },
    { id: 'views', label: 'Saved Views' },
  ];

  return (
    <header className="h-[54px] shrink-0 bg-[#080C12] border-b border-[#1A2430] px-4 flex items-center justify-between gap-4 z-40">
      {/* Left: Brand + Primary Nav */}
      <div className="flex items-center h-full gap-5 min-w-0">
        <button
          onClick={() => setActiveTab('live')}
          className="flex items-center gap-2.5 shrink-0 focus:outline-none"
        >
          <BrandLogo size={26} />
          <span className="text-[17px] font-bold tracking-[0.03em] text-[#F1F5F9]">
            CAMPUS VISION
          </span>
        </button>

        <div className="h-5 w-px bg-[#25303D]" />

        <nav className="flex items-center h-full gap-6">
          {navItems.map((item) => {
            const isActive =
              activeTab === item.id || (item.id === 'views' && activeTab === 'builder');
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative h-full flex items-center text-[14px] font-medium transition-colors ${
                  isActive ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1E7CF5] rounded-t-sm" />
                )}
              </button>
            );
          })}
        </nav>

        {demoMode && (
          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#F5B942]/15 text-[#F5B942] border border-[#F5B942]/30">
            Demo Mode
          </span>
        )}
      </div>

      {/* Right: Online status, Add Camera, Settings, Clock */}
      <div className="flex items-center gap-3.5 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-[13px] font-medium text-[#CBD5E1]">
          <span
            className={`w-2 h-2 rounded-full ${
              onlineCount > 0 ? 'bg-[#22C58B]' : 'bg-[#64748B]'
            }`}
          />
          <span className="font-mono text-[12px]">
            {onlineCount}/{totalCount}
          </span>
          <span className="text-[#94A3B8] font-normal">Online</span>
        </div>

        <button
          onClick={() => setAddCameraModalOpen(true)}
          className="inline-flex items-center gap-1.5 bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-[13px] font-medium px-3.5 py-[7px] rounded-[7px] transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Add Camera
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          title="Settings"
          className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#111923] transition-colors"
        >
          <Settings className="w-[18px] h-[18px]" />
        </button>

        <div className="h-5 w-px bg-[#25303D]" />

        <div className="flex items-center gap-2.5 text-[12px] font-mono text-[#CBD5E1] whitespace-nowrap">
          <span className="font-semibold text-[#F1F5F9]">{time}</span>
          <span className="text-[#94A3B8]">{date}</span>
        </div>
      </div>
    </header>
  );
};
