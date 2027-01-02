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
      <div className="w-full max-w-[820px] h-[560px] max-h-[90vh] bg-cv-surface border border-cv-border rounded-[16px] shadow-2xl flex overflow-hidden">
        {/* Left Navigation */}
        <aside className="w-[210px] shrink-0 bg-[#22191b] border-r border-cv-border-subtle p-3 flex flex-col">
          <div className="px-2.5 py-2 text-[15px] font-semibold text-cv-text">Settings</div>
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
                      ? 'bg-cv-elevated text-[#fff8f1]'
                      : 'text-cv-text-secondary hover:text-[#f5e9e2] hover:bg-cv-surface2'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#ff9485]' : ''}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="px-2.5 py-2 text-[11px] font-mono text-cv-muted">
            Chakra SRE Campus View
          </div>
        </aside>

        {/* Right Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-cv-border-subtle flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-cv-text capitalize">
              {section === 'system'
                ? 'System & Streaming Gateway'
                : section === 'network'
                ? 'Network & Server'
                : section}
            </h3>
            <button onClick={() => setSettingsOpen(false)} className="text-cv-text-secondary hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {section === 'general' && (
              <>
                <div className="p-4 rounded-xl bg-cv-bg border border-cv-border-subtle space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[13px] font-semibold text-cv-text">Demo Mode</div>
                      <div className="text-[11px] text-cv-text-secondary mt-0.5">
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
                    <div className="pt-2 border-t border-cv-border-subtle flex items-center justify-between">
                      <span className="text-[12px] text-[#e9dad4]">Simulated camera count</span>
                      <select
                        value={demoCameraCount}
                        onChange={(e) => setDemoMode(true, Number(e.target.value))}
                        className="bg-cv-surface border border-cv-border rounded-lg px-3 py-1.5 text-[12px] font-mono text-cv-text"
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
                  <div className="flex items-center justify-between py-2 border-b border-cv-border-subtle">
                    <span className="text-[#e9dad4]">Default Video Fit Mode</span>
                    <select
                      value={fitMode}
                      onChange={(e) => setFitMode(e.target.value as any)}
                      className="bg-cv-bg border border-cv-border rounded-lg px-3 py-1.5 text-[12px] text-cv-text"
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
                  <span className="text-[13px] text-[#f5e9e2]">Theme</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleTheme('dark')}
                      className={`px-3 py-1.5 rounded-lg text-[12px] border ${
                        theme === 'dark'
                          ? 'bg-[#bc2632]/20 border-cv-accent text-white'
                          : 'bg-cv-bg border-cv-border text-cv-text-secondary'
                      }`}
                    >
                      Army Red
                    </button>
                    <button
                      onClick={() => toggleTheme('true-black')}
                      className={`px-3 py-1.5 rounded-lg text-[12px] border ${
                        theme === 'true-black'
                          ? 'bg-[#bc2632]/20 border-cv-accent text-white'
                          : 'bg-cv-bg border-cv-border text-cv-text-secondary'
                      }`}
                    >
                      True Black
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[13px] text-[#f5e9e2]">Camera tile spacing (gap)</span>
                  <select
                    value={tileGap}
                    onChange={(e) => setTileGap(Number(e.target.value))}
                    className="bg-cv-bg border border-cv-border rounded-lg px-3 py-1.5 text-[12px] font-mono text-cv-text"
                  >
                    {[0, 2, 4, 6, 8].map((g) => (
                      <option key={g} value={g}>
                        {g} px
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-cv-border-subtle space-y-3">
                  {[
                    { key: 'showCameraNames', label: 'Show camera names', val: showCameraNames },
                    { key: 'showLiveIndicators', label: 'Show live status dots', val: showLiveIndicators },
                    { key: 'showTimestamps', label: 'Show timestamps', val: showTimestamps },
                    { key: 'showIpAddresses', label: 'Show IP addresses on tiles', val: showIpAddresses },
                    { key: 'showResolution', label: 'Show resolution on tiles', val: showResolution },
                    { key: 'showFps', label: 'Show FPS on tiles', val: showFps },
                  ].map((opt) => (
                    <div key={opt.key} className="flex items-center justify-between">
                      <span className="text-[13px] text-[#f5e9e2]">{opt.label}</span>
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
                <div className="p-4 rounded-xl bg-cv-bg border border-cv-border-subtle space-y-2">
                  <div className="font-semibold text-cv-text">Streaming Architecture</div>
                  <p className="text-[12px] text-cv-text-secondary leading-relaxed">
                    Chakra SRE Campus View uses MediaMTX as a dedicated local streaming gateway. Cameras connect over RTSP (TCP/UDP) and are delivered to browser clients via low-latency WebRTC (WHEP) with automatic HLS.js fallback. Zero internet STUN/TURN servers are required.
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
                    className="flex-1 bg-cv-bg border border-cv-border rounded-lg px-3.5 py-2 text-[13px] text-cv-text"
                  />
                  <button
                    onClick={handleCreateGroup}
                    className="inline-flex items-center gap-1.5 bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium px-4 py-2 rounded-lg"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </button>
                </div>
                <div className="divide-y divide-cv-border-subtle bg-cv-bg border border-cv-border-subtle rounded-xl">
                  {groups.map((g) => (
                    <div key={g.id} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-medium text-cv-text">{g.group_name}</div>
                        <div className="text-[11px] text-cv-muted">{g.camera_count} cameras</div>
                      </div>
                      <button
                        onClick={() => handleDeleteGroup(g.id)}
                        className="p-1.5 text-cv-muted hover:text-cv-offline"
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
                  <div className="p-3.5 rounded-xl bg-cv-bg border border-cv-border-subtle">
                    <div className="text-[11px] text-cv-muted uppercase">Backend &amp; DB</div>
                    <div className="text-[14px] font-semibold text-cv-online mt-1">
                      {sysStatus ? 'Healthy (SQLite WAL)' : 'Checking...'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-cv-bg border border-cv-border-subtle">
                    <div className="text-[11px] text-cv-muted uppercase">MediaMTX Gateway</div>
                    <div
                      className={`text-[14px] font-semibold mt-1 ${
                        sysStatus?.streaming?.gateway_running ? 'text-cv-online' : 'text-cv-warning'
                      }`}
                    >
                      {sysStatus?.streaming?.gateway_running
                        ? `Running (${sysStatus.streaming.active_paths} paths)`
                        : 'Not Started'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-cv-bg border border-cv-border-subtle">
                    <div className="text-[11px] text-cv-muted uppercase">FFmpeg / FFprobe</div>
                    <div className="text-[13px] font-mono text-[#f5e9e2] mt-1">
                      {sysStatus?.streaming?.ffmpeg_found ? 'Bundled' : 'Not Bundled'} /{' '}
                      {sysStatus?.streaming?.ffprobe_found ? 'Bundled' : 'Not Bundled'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-cv-bg border border-cv-border-subtle">
                    <div className="text-[11px] text-cv-muted uppercase">Disk Space Free</div>
                    <div className="text-[13px] font-mono text-[#f5e9e2] mt-1">
                      {sysStatus ? `${sysStatus.disk_free_gb} GB / ${sysStatus.disk_total_gb} GB` : '—'}
                    </div>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-cv-bg border border-cv-border-subtle text-[12px] text-cv-text-secondary">
                  <span className="text-cv-online font-medium">Offline Ready:</span> All frontend fonts, icons, styles, and scripts are bundled locally with zero internet or CDN dependencies.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
