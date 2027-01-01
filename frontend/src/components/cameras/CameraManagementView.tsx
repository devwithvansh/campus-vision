import React, { useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Upload,
  List,
  LayoutGrid,
  Video,
  Pencil,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import type { Camera, CameraGroup } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { api } from '../../services/api';
import { DemoSceneCanvas } from '../monitoring/DemoSceneCanvas';

interface Props {
  cameras: Camera[];
  groups: CameraGroup[];
  onRefresh: () => void;
}

export const CameraManagementView: React.FC<Props> = ({ cameras, groups, onRefresh }) => {
  const {
    setBulkImportOpen,
    setEditingCamera,
    setActiveTab,
    setExpandedCameraId,
    statusOverrides,
    addToast,
  } = useAppStore();

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');
  const [perPage, setPerPage] = useState(8);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const uniqueGroups = useMemo(
    () => Array.from(new Set(cameras.map((c) => c.group_name || 'Ungrouped'))),
    [cameras]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cameras.filter((c) => {
      if (groupFilter !== 'all' && (c.group_name || 'Ungrouped') !== groupFilter) return false;
      const st = c.is_demo ? c.status : statusOverrides[c.id]?.status || c.status;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q && !c.camera_name.toLowerCase().includes(q) && !c.ip_address.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cameras, search, groupFilter, statusFilter, statusOverrides]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  const handleDelete = async (cam: Camera) => {
    if (cam.is_demo) return;
    if (!window.confirm(`Delete camera "${cam.camera_name}"?`)) return;
    try {
      await api.deleteCamera(cam.id);
      addToast({ type: 'success', title: 'Camera removed', description: cam.camera_name });
      onRefresh();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Delete failed', description: err?.message });
    }
  };

  const handleReconnect = async (cam: Camera) => {
    if (cam.is_demo) return;
    try {
      await api.reconnectCamera(cam.id);
      addToast({ type: 'info', title: 'Reconnecting camera', description: cam.camera_name });
      onRefresh();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Reconnect failed', description: err?.message });
    }
  };

  const groupCount = groups.length || uniqueGroups.length;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#080C12] px-6 py-5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h1 className="text-[24px] font-semibold text-[#F8FAFC] leading-tight">
            Camera Management
          </h1>
          <p className="text-[13px] text-[#94A3B8] mt-1">
            {cameras.length} cameras across {groupCount} groups
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-2 bg-[#0D131C] hover:bg-[#17212D] border border-[#25303D] text-[#E2E8F0] text-[13px] font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={() => setBulkImportOpen(true)}
            className="inline-flex items-center gap-2 bg-[#0D131C] hover:bg-[#17212D] border border-[#25303D] text-[#E2E8F0] text-[13px] font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Upload className="w-4 h-4" />
            Import Cameras
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative w-full max-w-[330px]">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or IP address"
              className="w-full bg-[#0D131C] border border-[#25303D] rounded-lg pl-9 pr-3 py-2 text-[13px] text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E7CF5]"
            />
          </div>

          <div className="relative">
            <select
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setPage(1);
              }}
              className="appearance-none bg-[#0D131C] border border-[#25303D] rounded-lg pl-3.5 pr-9 py-2 text-[13px] text-[#E2E8F0] focus:outline-none focus:border-[#1E7CF5]"
            >
              <option value="all">All groups</option>
              {uniqueGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none w-4 h-4 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="appearance-none bg-[#0D131C] border border-[#25303D] rounded-lg pl-3.5 pr-9 py-2 text-[13px] text-[#E2E8F0] focus:outline-none focus:border-[#1E7CF5]"
            >
              <option value="all">All statuses</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
            </select>
            <ChevronDown className="pointer-events-none w-4 h-4 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex items-center bg-[#0D131C] border border-[#25303D] rounded-lg overflow-hidden">
          <button
            onClick={() => setViewMode('table')}
            className={`p-2 transition-colors ${
              viewMode === 'table' ? 'bg-[#1E7CF5] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
            title="Table View"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('card')}
            className={`p-2 transition-colors ${
              viewMode === 'card' ? 'bg-[#1E7CF5] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
            title="Card View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Table / Card View */}
      {!filtered.length ? <section className="flex-1 grid place-content-center text-center text-slate-400"><h3 className="text-xl text-white mb-2">{cameras.length?'No matching cameras':'No cameras connected yet'}</h3>{cameras.length?'Try clearing the search and filters.':'Use Add Camera or import a CSV or Excel file to get started.'}</section> : viewMode === 'table' ? (
        <div className="flex-1 overflow-auto bg-[#0D131C] border border-[#1A2430] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1A2430] text-[12px] font-medium text-[#94A3B8] bg-[#0B1018]">
                <th className="w-11 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      pageItems.length > 0 && pageItems.every((c) => selectedIds.includes(c.id))
                    }
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? pageItems.map((c) => c.id) : [])
                    }
                    className="accent-[#1E7CF5]"
                  />
                </th>
                <th className="px-3 py-3">Camera name</th>
                <th className="px-3 py-3">IP address</th>
                <th className="px-3 py-3">Group</th>
                <th className="px-3 py-3">Manufacturer</th>
                <th className="px-3 py-3">Resolution</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Last connected</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2430] text-[13px]">
              {pageItems.map((cam) => {
                const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
                const isOnline = st === 'online';
                return (
                  <tr
                    key={cam.id}
                    className="hover:bg-[#111923]/80 transition-colors"
                  >
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(cam.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(cam.id)
                              ? prev.filter((id) => id !== cam.id)
                              : [...prev, cam.id]
                          )
                        }
                        className="accent-[#1E7CF5]"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className="w-[74px] h-[42px] rounded-md overflow-hidden bg-[#05080C] border border-[#25303D] shrink-0 flex items-center justify-center">
                          {cam.is_demo ? (
                            <DemoSceneCanvas
                              scene={cam.scene}
                              cameraName={cam.camera_name}
                              seed={Math.abs(cam.id)}
                              compact
                            />
                          ) : (
                            <Video className="w-4 h-4 text-[#64748B]" />
                          )}
                        </div>
                        <span className="font-semibold text-[#F1F5F9]">{cam.camera_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[#CBD5E1]">{cam.ip_address}</td>
                    <td className="px-3 py-2.5 text-[#CBD5E1]">{cam.group_name || '—'}</td>
                    <td className="px-3 py-2.5 text-[#CBD5E1]">{cam.manufacturer}</td>
                    <td className="px-3 py-2.5 font-mono text-[#CBD5E1]">
                      {cam.resolution || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${
                          isOnline
                            ? 'bg-[#22C58B]/15 text-[#22C58B] border-[#22C58B]/30'
                            : 'bg-[#EF5350]/15 text-[#EF5350] border-[#EF5350]/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isOnline ? 'bg-[#22C58B]' : 'bg-[#EF5350]'
                          }`}
                        />
                        {isOnline ? 'Online' : st.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[#CBD5E1]">
                      {isOnline ? 'Just now' : cam.last_connected_at ? 'Recently' : 'Never'}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="relative flex items-center justify-end gap-2">
                        <button
                          onClick={() => {
                            setActiveTab('live');
                            setExpandedCameraId(cam.id);
                          }}
                          title="View Live Feed"
                          className="p-1.5 rounded-md text-[#CBD5E1] hover:text-white hover:bg-[#17212D]"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                        {!cam.is_demo && (
                          <button
                            onClick={() => setEditingCamera(cam)}
                            title="Edit Camera"
                            className="p-1.5 rounded-md text-[#CBD5E1] hover:text-white hover:bg-[#17212D]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setOpenMenuId(openMenuId === cam.id ? null : cam.id)}
                          className="p-1.5 rounded-md text-[#CBD5E1] hover:text-white hover:bg-[#17212D]"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {openMenuId === cam.id && (
                          <div className="absolute top-8 right-0 z-30 w-40 bg-[#111923] border border-[#25303D] rounded-lg shadow-xl py-1 text-[12px]">
                            <button
                              onClick={() => {
                                handleReconnect(cam);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-[#17212D] text-[#E2E8F0] flex items-center gap-2"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Reconnect
                            </button>
                            {!cam.is_demo && (
                              <button
                                onClick={() => {
                                  handleDelete(cam);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-[#EF5350]/15 text-[#EF5350] flex items-center gap-2"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-[#64748B] text-[13px]">
                    No cameras found. Click <strong className="text-[#CBD5E1]">+ Add Camera</strong> to connect your first campus camera.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex-1 overflow-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 content-start">
          {pageItems.map((cam) => {
            const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
            const isOnline = st === 'online';
            return (
              <div
                key={cam.id}
                className="bg-[#0D131C] border border-[#1A2430] rounded-xl overflow-hidden hover:border-[#25303D] transition-colors"
              >
                <div className="aspect-video bg-[#05080C] relative flex items-center justify-center">
                  {cam.is_demo ? (
                    <DemoSceneCanvas scene={cam.scene} cameraName={cam.camera_name} seed={Math.abs(cam.id)} compact />
                  ) : (
                    <Video className="w-7 h-7 text-[#334155]" />
                  )}
                  <span
                    className={`absolute top-2 right-2 w-2.5 h-2.5 rounded-full ${
                      isOnline ? 'bg-[#22C58B]' : 'bg-[#EF5350]'
                    }`}
                  />
                </div>
                <div className="p-3">
                  <div className="text-[13px] font-semibold text-[#F1F5F9] truncate">{cam.camera_name}</div>
                  <div className="text-[11px] font-mono text-[#94A3B8] mt-0.5">{cam.ip_address}</div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-[11px] text-[#64748B]">{cam.group_name || 'Ungrouped'}</span>
                    <button
                      onClick={() => {
                        setActiveTab('live');
                        setExpandedCameraId(cam.id);
                      }}
                      className="text-[11px] text-[#3B82F6] hover:text-[#60A5FA] font-medium"
                    >
                      Live View
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer */}
      <div className="mt-3.5 flex items-center justify-between text-[13px] text-[#94A3B8]">
        <span>
          Showing {filtered.length === 0 ? 0 : (safePage - 1) * perPage + 1}–
          {Math.min(safePage * perPage, filtered.length)} of {filtered.length} cameras
        </span>

        <div className="flex items-center gap-4">
          <div className="relative">
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="appearance-none bg-[#0D131C] border border-[#25303D] rounded-lg pl-3 pr-8 py-1.5 text-[12px] text-[#E2E8F0]"
            >
              <option value={8}>8 per page</option>
              <option value={16}>16 per page</option>
              <option value={24}>24 per page</option>
              <option value={50}>50 per page</option>
            </select>
            <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-md hover:bg-[#111923] disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((pNum) => (
              <button
                key={pNum}
                onClick={() => setPage(pNum)}
                className={`w-7 h-7 rounded-md text-[12px] font-medium transition-colors ${
                  pNum === safePage
                    ? 'bg-[#1E7CF5] text-white'
                    : 'text-[#CBD5E1] hover:bg-[#111923]'
                }`}
              >
                {pNum}
              </button>
            ))}
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-md hover:bg-[#111923] disabled:opacity-35"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
