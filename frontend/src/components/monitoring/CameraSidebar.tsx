import React, { useMemo, useState } from 'react';
import { Search, Plus, Video, ChevronDown, ChevronRight } from 'lucide-react';
import type { Camera } from '../../types';
import { useAppStore } from '../../stores/useAppStore';

interface Props {
  cameras: Camera[];
  onOpenCamera: (camera: Camera) => void;
}

export const CameraSidebar: React.FC<Props> = ({ cameras, onOpenCamera }) => {
  const {
    sidebarOpen,
    selectedCameraIds,
    toggleSelectedCamera,
    setSelectedCameraIds,
    setAddCameraModalOpen,
    statusOverrides,
  } = useAppStore();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cameras.filter((c) => {
      const st = c.is_demo ? c.status : statusOverrides[c.id]?.status || c.status;
      if (filter === 'online' && st !== 'online') return false;
      if (filter === 'offline' && st === 'online') return false;
      if (q && !c.camera_name.toLowerCase().includes(q) && !c.ip_address.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cameras, search, filter, statusOverrides]);

  const grouped = useMemo(() => {
    const map: Record<string, Camera[]> = {};
    for (const c of filtered) {
      const g = c.group_name || 'Ungrouped';
      if (!map[g]) map[g] = [];
      map[g].push(c);
    }
    return map;
  }, [filtered]);

  if (!sidebarOpen) return null;

  return (
    <aside className="w-[268px] shrink-0 bg-[#0D131C] border-r border-[#1A2430] flex flex-col h-full select-none z-20">
      <div className="p-3 border-b border-[#1A2430] space-y-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cameras..."
            className="w-full bg-[#080C12] border border-[#25303D] rounded-lg pl-8 pr-2.5 py-1.5 text-[12px] text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E7CF5]"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#080C12] p-0.5 rounded-lg border border-[#1A2430]">
          {(['all', 'online', 'offline'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`flex-1 py-1 text-[11px] font-medium rounded-md capitalize transition-colors ${
                filter === tab ? 'bg-[#17212D] text-[#F1F5F9]' : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#94A3B8]">{selectedCameraIds.length} selected</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedCameraIds(cameras.map((c) => c.id))}
              className="text-[#3B82F6] hover:text-[#60A5FA]"
            >
              All
            </button>
            <button
              onClick={() => setSelectedCameraIds([])}
              className="text-[#64748B] hover:text-[#CBD5E1]"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {Object.entries(grouped).map(([groupName, items]) => {
          const isCollapsed = collapsed[groupName];
          return (
            <div key={groupName}>
              <button
                onClick={() => setCollapsed((s) => ({ ...s, [groupName]: !s[groupName] }))}
                className="w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] hover:text-[#94A3B8]"
              >
                <span className="flex items-center gap-1.5">
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  {groupName}
                </span>
                <span className="font-mono text-[10px]">{items.length}</span>
              </button>
              {!isCollapsed && (
                <div className="space-y-0.5 pl-1">
                  {items.map((cam) => {
                    const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
                    const checked = selectedCameraIds.includes(cam.id);
                    return (
                      <div
                        key={cam.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/cv-camera-id', String(cam.id));
                        }}
                        onDoubleClick={() => onOpenCamera(cam)}
                        className="group flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[#111923] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectedCamera(cam.id)}
                          className="accent-[#1E7CF5] rounded border-[#25303D]"
                        />
                        <Video className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] text-[#E2E8F0] truncate">{cam.camera_name}</div>
                          <div className="text-[10px] font-mono text-[#64748B] truncate">{cam.ip_address}</div>
                        </div>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            st === 'online' ? 'bg-[#22C58B]' : 'bg-[#EF5350]'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="text-center text-[12px] text-[#64748B] py-8">No cameras match</div>
        )}
      </div>

      <div className="p-2.5 border-t border-[#1A2430]">
        <button
          onClick={() => setAddCameraModalOpen(true)}
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#111923] hover:bg-[#17212D] border border-[#25303D] text-[12px] font-medium text-[#E2E8F0] transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-[#1E7CF5]" />
          Add Camera
        </button>
      </div>
    </aside>
  );
};
