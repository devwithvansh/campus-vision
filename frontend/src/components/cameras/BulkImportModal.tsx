import React, { useState } from 'react';
import { X, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import type { CameraGroup } from '../../types';
import { api } from '../../services/api';
import { useAppStore } from '../../stores/useAppStore';

interface Props {
  groups: CameraGroup[];
  onImported: () => void;
}

export const BulkImportModal: React.FC<Props> = ({ groups, onImported }) => {
  const { bulkImportOpen, setBulkImportOpen, addToast } = useAppStore();
  const [ipText, setIpText] = useState('');
  const [manufacturer, setManufacturer] = useState('Hikvision');
  const [groupId, setGroupId] = useState<string>('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rtspPort, setRtspPort] = useState(554);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<{
    imported: number;
    skipped: number;
    errors: Array<{ ip_address: string; error: string }>;
  } | null>(null);

  if (!bulkImportOpen) return null;

  const lines = ipText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const handleImport = async () => {
    if (lines.length === 0) return;
    setSubmitting(true);
    setSummary(null);
    try {
      const items = lines.map((line, idx) => {
        const parts = line.split(',').map((p) => p.trim());
        const ip = parts[0];
        const name = parts[1] || `Camera ${idx + 1} (${ip})`;
        return {
          camera_name: name,
          ip_address: ip,
          manufacturer,
          group_id: groupId ? Number(groupId) : null,
          username,
          password,
          rtsp_port: rtspPort,
        };
      });
      const res = await api.bulkImport(items, true);
      setSummary(res);
      addToast({
        type: 'success',
        title: `Imported ${res.imported} camera(s)`,
        description: res.skipped ? `${res.skipped} duplicate(s) skipped.` : undefined,
      });
      onImported();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Import failed', description: err?.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-4">
      <div className="w-full max-w-[640px] bg-cv-surface border border-cv-border rounded-[16px] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-cv-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-[#ff9485]" />
            <h2 className="text-[18px] font-semibold text-cv-text">Bulk Import Cameras</h2>
          </div>
          <button onClick={() => setBulkImportOpen(false)} className="text-cv-text-secondary hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
              IP addresses (one per line, optional CSV format: <span className="font-mono text-cv-text-secondary">192.168.1.101, Main Gate</span>)
            </label>
            <input className="my-2 block text-xs" type="file" accept=".csv,.xlsx" onChange={async e=>{
              const f=e.target.files?.[0];if(!f)return;
              try{const r=await fetch('/api/cameras/import/preview',{method:'POST',body:f});
                if(!r.ok)throw Error('Use CSV or XLSX with IP address and camera name in the first two columns');
                setIpText((await r.json()).join('\n'))
              }catch(err){addToast({type:'error',title:String(err)})}
            }}/>
            <textarea
              value={ipText}
              onChange={(e) => setIpText(e.target.value)}
              rows={6}
              placeholder={"192.168.1.101, Main Gate Entry\n192.168.1.102, Main Gate Exit\n192.168.1.103"}
              className="w-full bg-cv-bg border border-cv-border rounded-lg px-3.5 py-2.5 text-[13px] font-mono text-cv-text placeholder-[#815f5b] focus:outline-none focus:border-cv-accent"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] text-[#e9dad4] mb-1">Manufacturer</label>
              <select
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-[13px] text-cv-text"
              >
                <option>Hikvision</option>
                <option>Dahua</option>
                <option>CP Plus</option>
                <option>Axis</option>
                <option>Uniview</option>
                <option>Generic RTSP</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] text-[#e9dad4] mb-1">Camera group</label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-[13px] text-cv-text"
              >
                <option value="">Ungrouped</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.group_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] text-[#e9dad4] mb-1">RTSP port</label>
              <input
                type="number"
                value={rtspPort}
                onChange={(e) => setRtspPort(Number(e.target.value))}
                className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-[13px] font-mono text-cv-text"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-[#e9dad4] mb-1">Common username (optional)</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-[13px] text-cv-text"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#e9dad4] mb-1">Common password (optional)</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-[13px] text-cv-text"
              />
            </div>
          </div>

          {summary && (
            <div className="p-3 rounded-lg bg-cv-bg border border-cv-border space-y-1.5 text-[12px]">
              <div className="flex items-center gap-2 text-cv-online">
                <CheckCircle2 className="w-4 h-4" />
                Imported: {summary.imported} • Skipped duplicates: {summary.skipped}
              </div>
              {summary.errors.map((e, i) => (
                <div key={i} className="flex items-center gap-2 text-cv-offline font-mono">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {e.ip_address}: {e.error}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#22191b] border-t border-cv-border-subtle flex items-center justify-between">
          <span className="text-[12px] text-cv-text-secondary">{lines.length} line(s) detected</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setBulkImportOpen(false)}
              className="px-4 py-2 rounded-lg bg-cv-surface2 border border-cv-border text-[13px] text-[#f5e9e2]"
            >
              Close
            </button>
            <button
              onClick={handleImport}
              disabled={submitting || lines.length === 0}
              className="px-5 py-2 rounded-lg bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium disabled:opacity-50"
            >
              {submitting ? 'Importing...' : `Import ${lines.length} Camera(s)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
