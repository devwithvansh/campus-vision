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
  const [viewMode, setViewMode] = useState<'table' | 'card'>('card');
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
    <div className="station-page camera-page flex-1 flex flex-col overflow-hidden bg-cv-bg px-6 py-5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h1 className="text-[24px] font-semibold text-[#fff8f1] leading-tight">
            Camera Management
          </h1>
          <p className="text-[13px] text-cv-text-secondary mt-1">
            {cameras.length} cameras across {groupCount} groups
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-2 bg-cv-surface hover:bg-cv-elevated border border-cv-border text-[#f5e9e2] text-[13px] font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={() => setBulkImportOpen(true)}
            className="inline-flex items-center gap-2 bg-cv-surface hover:bg-cv-elevated border border-cv-border text-[#f5e9e2] text-[13px] font-medium px-4 py-2 rounded-lg transition-colors"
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
            <Search className="w-4 h-4 text-cv-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or IP address"
              className="w-full bg-cv-surface border border-cv-border rounded-lg pl-9 pr-3 py-2 text-[13px] text-cv-text placeholder-cv-muted focus:outline-none focus:border-cv-accent"
            />
          </div>

          <div className="relative">
            <select
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setPage(1);
              }}
              className="appearance-none bg-cv-surface border border-cv-border rounded-lg pl-3.5 pr-9 py-2 text-[13px] text-[#f5e9e2] focus:outline-none focus:border-cv-accent"
            >
              <option value="all">All groups</option>
              {uniqueGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="appearance-none bg-cv-surface border border-cv-border rounded-lg pl-3.5 pr-9 py-2 text-[13px] text-[#f5e9e2] focus:outline-none focus:border-cv-accent"
            >
              <option value="all">All statuses</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
            </select>
            <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex items-center bg-cv-surface border border-cv-border rounded-lg overflow-hidden">
          <button
            onClick={() => setViewMode('table')}
            className={`p-2 transition-colors ${
              viewMode === 'table' ? 'bg-cv-accent text-white' : 'text-cv-text-secondary hover:text-white'
            }`}
            title="Table View"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('card')}
            className={`p-2 transition-colors ${
              viewMode === 'card' ? 'bg-cv-accent text-white' : 'text-cv-text-secondary hover:text-white'
            }`}
            title="Card View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Table / Card View */}
      {!filtered.length ? <section className="camera-empty flex-1 grid place-content-center text-center text-cv-text-secondary"><h3 className="text-xl text-white mb-2">{cameras.length?'No matching cameras':'No cameras connected yet'}</h3>{cameras.length?'Try clearing the search and filters.':'Use Add Camera or import a CSV or Excel file to get started.'}</section> : viewMode === 'table' ? (
        <div className="flex-1 overflow-auto bg-cv-surface border border-cv-border-subtle rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-cv-border-subtle text-[12px] font-medium text-cv-text-secondary bg-[#22191b]">
                <th className="w-11 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      pageItems.length > 0 && pageItems.every((c) => selectedIds.includes(c.id))
                    }
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? pageItems.map((c) => c.id) : [])
                    }
                    className="accent-cv-accent"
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
            <tbody className="divide-y divide-cv-border-subtle text-[13px]">
              {pageItems.map((cam) => {
                const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
                const isOnline = st === 'online';
                return (
                  <tr
                    key={cam.id}
                    className="hover:bg-[#34272a]/80 transition-colors"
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
                        className="accent-cv-accent"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className="w-[74px] h-[42px] rounded-md overflow-hidden bg-cv-tile border border-cv-border shrink-0 flex items-center justify-center">
                          {cam.is_demo ? (
                            <DemoSceneCanvas
                              scene={cam.scene}
                              cameraName={cam.camera_name}
                              seed={Math.abs(cam.id)}
                              compact
                            />
                          ) : (
                            <Video className="w-4 h-4 text-cv-muted" />
                          )}
                        </div>
                        <span className="font-semibold text-cv-text">{cam.camera_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[#e9dad4]">{cam.ip_address}</td>
                    <td className="px-3 py-2.5 text-[#e9dad4]">{cam.group_name || '—'}</td>
                    <td className="px-3 py-2.5 text-[#e9dad4]">{cam.manufacturer}</td>
                    <td className="px-3 py-2.5 font-mono text-[#e9dad4]">
                      {cam.resolution || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${
                          isOnline
                            ? 'bg-[#22C58B]/15 text-cv-online border-[#22C58B]/30'
                            : 'bg-[#ff736b]/15 text-cv-offline border-[#ff736b]/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isOnline ? 'bg-cv-online' : 'bg-cv-offline'
                          }`}
                        />
                        {isOnline ? 'Online' : st.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[#e9dad4]">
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
                          className="p-1.5 rounded-md text-[#e9dad4] hover:text-white hover:bg-cv-elevated"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                        {!cam.is_demo && (
                          <button
                            onClick={() => setEditingCamera(cam)}
                            title="Edit Camera"
                            className="p-1.5 rounded-md text-[#e9dad4] hover:text-white hover:bg-cv-elevated"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setOpenMenuId(openMenuId === cam.id ? null : cam.id)}
                          className="p-1.5 rounded-md text-[#e9dad4] hover:text-white hover:bg-cv-elevated"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {openMenuId === cam.id && (
                          <div className="absolute top-8 right-0 z-30 w-40 bg-cv-surface2 border border-cv-border rounded-lg shadow-xl py-1 text-[12px]">
                            <button
                              onClick={() => {
                                handleReconnect(cam);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-cv-elevated text-[#f5e9e2] flex items-center gap-2"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Reconnect
                            </button>
                            {!cam.is_demo && (
                              <button
                                onClick={() => {
                                  handleDelete(cam);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-[#ff736b]/15 text-cv-offline flex items-center gap-2"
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
                  <td colSpan={9} className="py-16 text-center text-cv-muted text-[13px]">
                    No cameras found. Click <strong className="text-[#e9dad4]">+ Add Camera</strong> to connect your first campus camera.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="profiles flex-1 overflow-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 content-start">
          {pageItems.map((cam) => {
            const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
            const isOnline = st === 'online';
            return (
              <div
                key={cam.id}
                className="cam-card bg-cv-surface border border-cv-border-subtle rounded-xl overflow-hidden hover:border-cv-border transition-colors"
              >
                <div className="aspect-video bg-cv-tile relative flex items-center justify-center">
                  {cam.is_demo ? (
                    <DemoSceneCanvas scene={cam.scene} cameraName={cam.camera_name} seed={Math.abs(cam.id)} compact />
                  ) : (
                    <div className="camera-art"><Video size={25}/>Camera profile</div>
                  )}
                  <span className={`cam-state ${isOnline ? 'connected' : ''}`}>{st.replace(/_/g,' ')}</span>
                  {!cam.is_demo && <button className="edit-cam" title="Edit camera" onClick={()=>setEditingCamera(cam)}><Pencil size={14}/></button>}
                </div>
                <div className="p-3">
                  <div className="text-[13px] font-semibold text-cv-text truncate">{cam.camera_name}</div>
                  <div className="text-[11px] font-mono text-cv-text-secondary mt-0.5">{cam.ip_address}</div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-[11px] text-cv-muted">{cam.group_name || 'Ungrouped'}</span>
                    <button
                      onClick={() => {
                        setActiveTab('live');
                        setExpandedCameraId(cam.id);
                      }}
                      className="text-[11px] text-[#ff9485] hover:text-[#ffccaa] font-medium"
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
      <div className="mt-3.5 flex items-center justify-between text-[13px] text-cv-text-secondary">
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
              className="appearance-none bg-cv-surface border border-cv-border rounded-lg pl-3 pr-8 py-1.5 text-[12px] text-[#f5e9e2]"
            >
              <option value={8}>8 per page</option>
              <option value={16}>16 per page</option>
              <option value={24}>24 per page</option>
              <option value={50}>50 per page</option>
            </select>
            <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-md hover:bg-cv-surface2 disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((pNum) => (
              <button
                key={pNum}
                onClick={() => setPage(pNum)}
                className={`w-7 h-7 rounded-md text-[12px] font-medium transition-colors ${
                  pNum === safePage
                    ? 'bg-cv-accent text-white'
                    : 'text-[#e9dad4] hover:bg-cv-surface2'
                }`}
              >
                {pNum}
              </button>
            ))}
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-md hover:bg-cv-surface2 disabled:opacity-35"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
