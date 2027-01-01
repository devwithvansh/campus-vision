import React from 'react';
import { Cctv, Plus, Upload, PlayCircle } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

export const EmptyState: React.FC = () => {
  const { setAddCameraModalOpen, setBulkImportOpen, setDemoMode } = useAppStore();

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#080C12] p-6">
      <div className="max-w-md w-full text-center">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#0D131C] border border-[#25303D] flex items-center justify-center mb-5 shadow-xl">
          <Cctv className="w-8 h-8 text-[#1E7CF5]" />
        </div>
        <h1 className="text-[22px] font-semibold text-[#F1F5F9] tracking-tight">
          Your monitoring space is ready.
        </h1>
        <p className="text-[14px] text-[#94A3B8] mt-2 leading-relaxed">
          Connect your campus cameras to begin centralized live monitoring.
        </p>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={() => setAddCameraModalOpen(true)}
            className="inline-flex items-center gap-2 bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-[13px] font-medium px-5 py-2.5 rounded-lg transition-colors shadow-lg shadow-[#1E7CF5]/20"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Add Camera
          </button>
          <button
            onClick={() => setBulkImportOpen(true)}
            className="inline-flex items-center gap-2 bg-[#0D131C] hover:bg-[#17212D] border border-[#25303D] text-[#E2E8F0] text-[13px] font-medium px-4 py-2.5 rounded-lg transition-colors"
          >
            <Upload className="w-4 h-4 text-[#94A3B8]" />
            Import Cameras
          </button>
        </div>

        <div className="mt-8 grid grid-cols-3 gap-3 text-left">
          {[
            { step: '1', text: 'Connect your cameras' },
            { step: '2', text: 'Choose your layout' },
            { step: '3', text: 'Start monitoring' },
          ].map((s) => (
            <div
              key={s.step}
              className="bg-[#0D131C] border border-[#1A2430] rounded-lg px-3 py-2.5 flex items-center gap-2.5"
            >
              <span className="w-5 h-5 rounded-full bg-[#17212D] text-[#60A5FA] text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
                {s.step}
              </span>
              <span className="text-[11px] text-[#94A3B8] leading-tight">{s.text}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-5 border-t border-[#1A2430]">
          <button
            onClick={() => setDemoMode(true, 24)}
            className="inline-flex items-center gap-2 text-[12px] text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
          >
            <PlayCircle className="w-4 h-4" />
            Launch Demo Mode (24 simulated test feeds)
          </button>
          <p className="text-[10px] text-[#64748B] mt-1">
            Isolated from production camera database for layout &amp; slideshow testing.
          </p>
        </div>
      </div>
    </div>
  );
};
