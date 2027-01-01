import React, { useMemo, useState } from 'react';
import { Video, X, Search, ChevronDown } from 'lucide-react';
import type { Camera } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { DemoSceneCanvas } from '../monitoring/DemoSceneCanvas';

interface Props {
  cameras: Camera[];
}

export const SelectCamerasDrawer: React.FC<Props> = ({ cameras }) => {
  const {
    selectCamerasOpen,
    setSelectCamerasOpen,
    selectedCameraIds,
    setSelectedCameraIds,
    statusOverrides,
  } = useAppStore();

  const [tab, setTab] = useState<'all' | 'selected'>('all');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [draft, setDraft] = useState<number[]>(selectedCameraIds);

  React.useEffect(() => {
    if (selectCamerasOpen) {
      setDraft(
        selectedCameraIds.length > 0 ? selectedCameraIds : cameras.slice(0, 8).map((c) => c.id)
      );
    }
  }, [selectCamerasOpen, selectedCameraIds, cameras]);

  const groups = useMemo(
    () => Array.from(new Set(cameras.map((c) => c.group_name || 'Ungrouped'))),
    [cameras]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cameras.filter((c) => {
      if (tab === 'selected' && !draft.includes(c.id)) return false;
      if (groupFilter !== 'all' && (c.group_name || 'Ungrouped') !== groupFilter) return false;
      const st = c.is_demo ? c.status : statusOverrides[c.id]?.status || c.status;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q && !c.camera_name.toLowerCase().includes(q) && !c.ip_address.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cameras, tab, draft, groupFilter, statusFilter, search, statusOverrides]);

  if (!selectCamerasOpen) return null;

  const toggle = (id: number) => {
    setDraft((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <aside className="fixed top-[54px] right-0 bottom-0 z-50 w-[390px] max-w-full bg-[#0D131C] border-l border-[#25303D] shadow-2xl flex flex-col">
      {/* Header */}
      <div className="px-5 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Video className="w-5 h-5 text-[#1E7CF5]" />
          <h2 className="text-[18px] font-semibold text-[#F1F5F9]">Select Cameras</h2>
        </div>
        <button
          onClick={() => setSelectCamerasOpen(false)}
          className="p-1 text-[#94A3B8] hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-5 border-b border-[#1A2430] flex items-center gap-6">
        <button
          onClick={() => setTab('all')}
          className={`relative py-2.5 text-[13px] font-medium ${
            tab === 'all' ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#CBD5E1]'
          }`}
        >
          All cameras ({cameras.length})
          {tab === 'all' && <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1E7CF5]" />}
        </button>
        <button
          onClick={() => setTab('selected')}
          className={`relative py-2.5 text-[13px] font-medium ${
            tab === 'selected' ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#CBD5E1]'
          }`}
        >
          Selected ({draft.length})
          {tab === 'selected' && (
            <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1E7CF5]" />
          )}
        </button>
      </div>

      {/* Filters */}
      <div className="px-5 pt-3.5 pb-2 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or IP address"
            className="w-full bg-[#080C12] border border-[#25303D] rounded-lg pl-9 pr-3 py-2 text-[13px] text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E7CF5]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="relative">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="w-full appearance-none bg-[#080C12] border border-[#25303D] rounded-lg pl-3 pr-8 py-1.5 text-[12px] text-[#E2E8F0] focus:outline-none focus:border-[#1E7CF5]"
            >
              <option value="all">All groups</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full appearance-none bg-[#080C12] border border-[#25303D] rounded-lg pl-3 pr-8 py-1.5 text-[12px] text-[#E2E8F0] focus:outline-none focus:border-[#1E7CF5]"
            >
              <option value="all">All statuses</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
            </select>
            <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 text-[12px]">
          <span className="text-[#CBD5E1] font-medium">{draft.length} selected</span>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setDraft(cameras.map((c) => c.id))}
              className="text-[#3B82F6] hover:text-[#60A5FA] font-medium"
            >
              Select all
            </button>
            <button
              onClick={() => setDraft([])}
              className="text-[#3B82F6] hover:text-[#60A5FA] font-medium"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Camera List */}
      <div className="flex-1 overflow-y-auto px-3 py-1 divide-y divide-[#1A2430]/70">
        {visible.map((cam) => {
          const checked = draft.includes(cam.id);
          const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
          return (
            <label
              key={cam.id}
              className="flex items-center gap-3 px-2 py-2.5 hover:bg-[#111923] rounded-lg cursor-pointer transition-colors"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(cam.id)}
                className="w-4 h-4 accent-[#1E7CF5] rounded border-[#25303D]"
              />
              <div className="w-[62px] h-[36px] rounded overflow-hidden bg-[#05080C] border border-[#1A2430] shrink-0 flex items-center justify-center">
                {cam.is_demo ? (
                  <DemoSceneCanvas scene={cam.scene} cameraName={cam.camera_name} seed={Math.abs(cam.id)} compact />
                ) : (
                  <Video className="w-4 h-4 text-[#64748B]" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium text-[#F1F5F9] truncate">{cam.camera_name}</div>
                <div className="text-[11px] font-mono text-[#94A3B8] truncate">{cam.ip_address}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 text-[12px]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    st === 'online' ? 'bg-[#22C58B]' : 'bg-[#EF5350]'
                  }`}
                />
                <span className={st === 'online' ? 'text-[#CBD5E1]' : 'text-[#EF5350]'}>
                  {st === 'online' ? 'Online' : 'Offline'}
                </span>
              </div>
            </label>
          );
        })}
      </div>

      {/* Footer */}
      <div className="p-4 bg-[#0A0F17] border-t border-[#1A2430] flex items-center gap-3">
        <button
          onClick={() => setSelectCamerasOpen(false)}
          className="flex-1 py-2.5 rounded-lg bg-[#111923] hover:bg-[#17212D] border border-[#25303D] text-[13px] font-medium text-[#E2E8F0] transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={() => {
            setSelectedCameraIds(draft);
            setSelectCamerasOpen(false);
          }}
          className="flex-[1.3] py-2.5 rounded-lg bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-[13px] font-medium transition-colors"
        >
          Apply Selection
        </button>
      </div>
    </aside>
  );
};
