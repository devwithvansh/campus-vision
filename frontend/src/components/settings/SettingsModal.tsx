import React, { useEffect, useState } from 'react';
import {
  X,
  Sliders,
  Palette,
  Radio,
  PlaySquare,
  FolderKanban,
  Server,
  Plus,
  Trash2,
  Network,
} from 'lucide-react';
import type { CameraGroup } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { api } from '../../services/api';
import { NetworkServerPanel } from './NetworkServerPanel';

interface Props {
  groups: CameraGroup[];
  onGroupsChanged: () => void;
}

export const SettingsModal: React.FC<Props> = ({ groups, onGroupsChanged }) => {
  const {
    settingsOpen,
    setSettingsOpen,
    theme,
    tileGap,
    fitMode,
    showCameraNames,
    showIpAddresses,
    showTimestamps,
    showLiveIndicators,
    showResolution,
    showFps,
    demoMode,
    demoCameraCount,
    setOverlayOption,
    setTileGap,
    setFitMode,
    setDemoMode,
    addToast,
  } = useAppStore();

  const [section, setSection] = useState<'general' | 'appearance' | 'streaming' | 'groups' | 'network' | 'system'>('general');
  const [sysStatus, setSysStatus] = useState<Record<string, any> | null>(null);
  const [newGroupName, setNewGroupName] = useState('');

  useEffect(() => {
    if (settingsOpen && section === 'system') {
      api.systemStatus().then(setSysStatus).catch(() => {});
    }
  }, [settingsOpen, section]);

  if (!settingsOpen) return null;

  const toggleTheme = (next: 'dark' | 'true-black') => {
    setOverlayOption('theme', next);
    document.documentElement.setAttribute('data-theme', next === 'true-black' ? 'true-black' : '');
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    try {
      await api.createGroup({ group_name: newGroupName.trim() });
      setNewGroupName('');
      onGroupsChanged();
      addToast({ type: 'success', title: 'Group created', description: newGroupName.trim() });
    } catch (err: any) {
      addToast({ type: 'error', title: 'Failed to create group', description: err?.message });
    }
  };

  const handleDeleteGroup = async (id: number) => {
    try {
      await api.deleteGroup(id);
      onGroupsChanged();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Failed to delete group', description: err?.message });
    }
  };

  const nav = [
    { id: 'general', label: 'General', icon: Sliders },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'streaming', label: 'Streaming', icon: Radio },
    { id: 'groups', label: 'Camera Groups', icon: FolderKanban },
    { id: 'network', label: 'Network & Server', icon: Network },
    { id: 'system', label: 'System & Gateway', icon: Server },
  ] as const;

  return (
    <div className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-4">
      <div className="w-full max-w-[820px] h-[560px] max-h-[90vh] bg-[#0D131C] border border-[#25303D] rounded-[16px] shadow-2xl flex overflow-hidden">
        {/* Left Navigation */}
        <aside className="w-[210px] shrink-0 bg-[#0A0F17] border-r border-[#1A2430] p-3 flex flex-col">
          <div className="px-2.5 py-2 text-[15px] font-semibold text-[#F1F5F9]">Settings</div>
          <nav className="mt-2 space-y-1 flex-1">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[#17212D] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#111923]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#1E7CF5]' : ''}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="px-2.5 py-2 text-[11px] font-mono text-[#64748B]">
            Campus Vision v1.0.0
          </div>
        </aside>

        {/* Right Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-[#1A2430] flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-[#F1F5F9] capitalize">
              {section === 'system'
                ? 'System & Streaming Gateway'
                : section === 'network'
                ? 'Network & Server'
                : section}
            </h3>
            <button onClick={() => setSettingsOpen(false)} className="text-[#94A3B8] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {section === 'general' && (
              <>
                <div className="p-4 rounded-xl bg-[#080C12] border border-[#1A2430] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[13px] font-semibold text-[#F1F5F9]">Demo Mode</div>
                      <div className="text-[11px] text-[#94A3B8] mt-0.5">
                        Test layouts, slideshows, and controls using isolated simulated camera feeds.
                      </div>
                    </div>
                    <button
                      type="button"
                      data-checked={demoMode}
                      onClick={() => setDemoMode(!demoMode, demoCameraCount)}
                      className="cv-switch"
                    >
                      <span className="cv-switch-thumb" />
                    </button>
                  </div>
                  {demoMode && (
                    <div className="pt-2 border-t border-[#1A2430] flex items-center justify-between">
                      <span className="text-[12px] text-[#CBD5E1]">Simulated camera count</span>
                      <select
                        value={demoCameraCount}
                        onChange={(e) => setDemoMode(true, Number(e.target.value))}
                        className="bg-[#0D131C] border border-[#25303D] rounded-lg px-3 py-1.5 text-[12px] font-mono text-[#F1F5F9]"
                      >
                        {[1, 4, 8, 16, 24, 32, 64].map((n) => (
                          <option key={n} value={n}>
                            {n} cameras
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="space-y-2 text-[13px]">
                  <div className="flex items-center justify-between py-2 border-b border-[#1A2430]">
                    <span className="text-[#CBD5E1]">Default Video Fit Mode</span>
                    <select
                      value={fitMode}
                      onChange={(e) => setFitMode(e.target.value as any)}
                      className="bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-1.5 text-[12px] text-[#F1F5F9]"
                    >
                      <option value="fit">Fit (Full image, no crop)</option>
                      <option value="fill">Fill (Fill tile)</option>
                      <option value="original">Original</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {section === 'appearance' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between py-1">
                  <span className="text-[13px] text-[#E2E8F0]">Theme</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleTheme('dark')}
                      className={`px-3 py-1.5 rounded-lg text-[12px] border ${
                        theme === 'dark'
                          ? 'bg-[#1E7CF5]/20 border-[#1E7CF5] text-white'
                          : 'bg-[#080C12] border-[#25303D] text-[#94A3B8]'
                      }`}
                    >
                      Midnight Dark
                    </button>
                    <button
                      onClick={() => toggleTheme('true-black')}
                      className={`px-3 py-1.5 rounded-lg text-[12px] border ${
                        theme === 'true-black'
                          ? 'bg-[#1E7CF5]/20 border-[#1E7CF5] text-white'
                          : 'bg-[#080C12] border-[#25303D] text-[#94A3B8]'
                      }`}
                    >
                      True Black
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[13px] text-[#E2E8F0]">Camera tile spacing (gap)</span>
                  <select
                    value={tileGap}
                    onChange={(e) => setTileGap(Number(e.target.value))}
                    className="bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-1.5 text-[12px] font-mono text-[#F1F5F9]"
                  >
                    {[0, 2, 4, 6, 8].map((g) => (
                      <option key={g} value={g}>
                        {g} px
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-[#1A2430] space-y-3">
                  {[
                    { key: 'showCameraNames', label: 'Show camera names', val: showCameraNames },
                    { key: 'showLiveIndicators', label: 'Show live status dots', val: showLiveIndicators },
                    { key: 'showTimestamps', label: 'Show timestamps', val: showTimestamps },
                    { key: 'showIpAddresses', label: 'Show IP addresses on tiles', val: showIpAddresses },
                    { key: 'showResolution', label: 'Show resolution on tiles', val: showResolution },
                    { key: 'showFps', label: 'Show FPS on tiles', val: showFps },
                  ].map((opt) => (
                    <div key={opt.key} className="flex items-center justify-between">
                      <span className="text-[13px] text-[#E2E8F0]">{opt.label}</span>
                      <button
                        type="button"
                        data-checked={opt.val}
                        onClick={() => setOverlayOption(opt.key, !opt.val)}
                        className="cv-switch"
                      >
                        <span className="cv-switch-thumb" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'streaming' && (
              <div className="space-y-3 text-[13px]">
                <div className="p-4 rounded-xl bg-[#080C12] border border-[#1A2430] space-y-2">
                  <div className="font-semibold text-[#F1F5F9]">Streaming Architecture</div>
                  <p className="text-[12px] text-[#94A3B8] leading-relaxed">
                    Campus Vision uses MediaMTX as a dedicated local streaming gateway. Cameras connect over RTSP (TCP/UDP) and are delivered to browser clients via low-latency WebRTC (WHEP) with automatic HLS.js fallback. Zero internet STUN/TURN servers are required.
                  </p>
                </div>
              </div>
            )}

            {section === 'groups' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <input
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="New group name (e.g. Hostels)"
                    className="flex-1 bg-[#080C12] border border-[#25303D] rounded-lg px-3.5 py-2 text-[13px] text-[#F1F5F9]"
                  />
                  <button
                    onClick={handleCreateGroup}
                    className="inline-flex items-center gap-1.5 bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-[13px] font-medium px-4 py-2 rounded-lg"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </button>
                </div>
                <div className="divide-y divide-[#1A2430] bg-[#080C12] border border-[#1A2430] rounded-xl">
                  {groups.map((g) => (
                    <div key={g.id} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-medium text-[#F1F5F9]">{g.group_name}</div>
                        <div className="text-[11px] text-[#64748B]">{g.camera_count} cameras</div>
                      </div>
                      <button
                        onClick={() => handleDeleteGroup(g.id)}
                        className="p-1.5 text-[#64748B] hover:text-[#EF5350]"
                        title="Delete group"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'network' && <NetworkServerPanel />}

            {section === 'system' && (
              <div className="space-y-3 text-[13px]">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-[#080C12] border border-[#1A2430]">
                    <div className="text-[11px] text-[#64748B] uppercase">Backend &amp; DB</div>
                    <div className="text-[14px] font-semibold text-[#22C58B] mt-1">
                      {sysStatus ? 'Healthy (SQLite WAL)' : 'Checking...'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#080C12] border border-[#1A2430]">
                    <div className="text-[11px] text-[#64748B] uppercase">MediaMTX Gateway</div>
                    <div
                      className={`text-[14px] font-semibold mt-1 ${
                        sysStatus?.streaming?.gateway_running ? 'text-[#22C58B]' : 'text-[#F5B942]'
                      }`}
                    >
                      {sysStatus?.streaming?.gateway_running
                        ? `Running (${sysStatus.streaming.active_paths} paths)`
                        : 'Not Started'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#080C12] border border-[#1A2430]">
                    <div className="text-[11px] text-[#64748B] uppercase">FFmpeg / FFprobe</div>
                    <div className="text-[13px] font-mono text-[#E2E8F0] mt-1">
                      {sysStatus?.streaming?.ffmpeg_found ? 'Bundled' : 'Not Bundled'} /{' '}
                      {sysStatus?.streaming?.ffprobe_found ? 'Bundled' : 'Not Bundled'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#080C12] border border-[#1A2430]">
                    <div className="text-[11px] text-[#64748B] uppercase">Disk Space Free</div>
                    <div className="text-[13px] font-mono text-[#E2E8F0] mt-1">
                      {sysStatus ? `${sysStatus.disk_free_gb} GB / ${sysStatus.disk_total_gb} GB` : '—'}
                    </div>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#080C12] border border-[#1A2430] text-[12px] text-[#94A3B8]">
                  <span className="text-[#22C58B] font-medium">Offline Ready:</span> All frontend fonts, icons, styles, and scripts are bundled locally with zero internet or CDN dependencies.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
