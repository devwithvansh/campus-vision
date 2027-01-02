import React, { useEffect, useState } from 'react';
import { Copy, Check, RefreshCw, Save, Wifi, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { useAppStore } from '../../stores/useAppStore';

export const NetworkServerPanel: React.FC = () => {
  const { addToast } = useAppStore();
  const [data, setData] = useState<any>(null);
  const [adapters, setAdapters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    mode: 'LOCAL',
    ip_mode: 'AUTO',
    server_ip: '',
    port: 8080,
    allowed_subnets: '192.168.1.0/24',
    enable_lan_access: false,
    preferred_adapter: '',
    require_login: false,
    enable_https: false,
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfgRes, adRes] = await Promise.all([api.getNetworkConfig(), api.listNetworkAdapters()]);
      setData(cfgRes);
      setAdapters(adRes.adapters || []);
      const c = cfgRes.config;
      setForm({
        mode: c.mode,
        ip_mode: c.ip_mode,
        server_ip: c.server_ip || '',
        port: c.port,
        allowed_subnets: (c.allowed_subnets || []).join(', '),
        enable_lan_access: !!c.enable_lan_access,
        preferred_adapter: c.preferred_adapter || '',
        require_login: !!c.require_login,
        enable_https: !!c.enable_https,
      });
    } catch (err: any) {
      addToast({ type: 'error', title: 'Could not load network settings', description: err?.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const copyUrl = () => {
    const url = data?.resolved?.client_url;
    if (!url) return;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const subnets = form.allowed_subnets
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.updateNetworkConfig({
        mode: form.mode,
        ip_mode: form.ip_mode,
        server_ip: form.server_ip.trim(),
        port: Number(form.port),
        allowed_subnets: subnets,
        enable_lan_access: form.enable_lan_access,
        preferred_adapter: form.preferred_adapter,
        require_login: form.require_login,
        enable_https: form.enable_https,
      });
      addToast({
        type: 'success',
        title: 'Saved to server-config.ini',
        description: `New URL: ${res.resolved?.client_url}. Restart Chakra SRE Campus View to apply.`,
      });
      await loadAll();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Save failed', description: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    try {
      const res = await api.testNetworkConfig();
      addToast({
        type: res.ok ? 'success' : 'warning',
        title: res.ok ? 'Network configuration valid' : 'Configuration warning',
        description: res.resolved?.warnings?.[0] || `Target URL: ${res.resolved?.client_url}`,
      });
    } catch (err: any) {
      addToast({ type: 'error', title: 'Test failed', description: err?.message });
    }
  };

  if (loading) {
    return <div className="text-[13px] text-cv-text-secondary">Loading server-config.ini...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Live Status Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-cv-bg border border-cv-border-subtle">
          <div className="text-[10px] uppercase text-cv-muted">Mode</div>
          <div className="text-[13px] font-semibold text-cv-text mt-0.5">
            {data?.resolved?.mode || 'LOCAL'}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-cv-bg border border-cv-border-subtle">
          <div className="text-[10px] uppercase text-cv-muted">Server IP</div>
          <div className="text-[13px] font-mono text-cv-online mt-0.5">
            {data?.resolved?.advertised_ip || '127.0.0.1'}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-cv-bg border border-cv-border-subtle">
          <div className="text-[10px] uppercase text-cv-muted">Clients</div>
          <div className="text-[13px] font-mono text-cv-text mt-0.5">
            {data?.connected_clients ?? 0} connected
          </div>
        </div>
        <div className="p-3 rounded-xl bg-cv-bg border border-cv-border-subtle">
          <div className="text-[10px] uppercase text-cv-muted">HTTPS</div>
          <div className="text-[13px] font-semibold text-[#e9dad4] mt-0.5">
            {form.enable_https ? (data?.https_cert_present ? 'Enabled' : 'Cert on restart') : 'Disabled'}
          </div>
        </div>
      </div>

      {/* Client URL Copy Box */}
      <div className="p-3.5 rounded-xl bg-cv-bg border border-cv-border-subtle flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-cv-muted">Client Access URL</div>
          <div className="text-[13px] font-mono text-[#ff9485] truncate">
            {data?.resolved?.client_url}
          </div>
        </div>
        <button
          onClick={copyUrl}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cv-surface2 hover:bg-cv-elevated border border-cv-border text-[12px] text-[#f5e9e2] shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-cv-online" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy URL'}
        </button>
      </div>

      {data?.resolved?.warnings?.length > 0 && (
        <div className="p-3 rounded-lg bg-[#F5B942]/10 border border-[#F5B942]/30 text-[12px] text-[#FCD34D] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{data.resolved.warnings.join(' ')}</div>
        </div>
      )}

      {/* Editable Settings (writes directly to server-config.ini) */}
      <div className="grid grid-cols-2 gap-3 text-[12px]">
        <div>
          <label className="block text-cv-text-secondary mb-1">Hosting Mode</label>
          <select
            value={form.mode}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                mode: e.target.value,
                enable_lan_access: e.target.value === 'LAN',
              }))
            }
            className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-cv-text"
          >
            <option value="LOCAL">LOCAL (This PC only)</option>
            <option value="LAN">LAN (Thin Clients)</option>
          </select>
        </div>

        <div>
          <label className="block text-cv-text-secondary mb-1">IP Selection</label>
          <select
            value={form.ip_mode}
            onChange={(e) => setForm((f) => ({ ...f, ip_mode: e.target.value }))}
            className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-cv-text"
          >
            <option value="AUTO">Automatic Detection</option>
            <option value="MANUAL">Manual IP</option>
          </select>
        </div>

        <div>
          <label className="block text-cv-text-secondary mb-1">Network Adapter</label>
          <select
            value={form.preferred_adapter}
            onChange={(e) => setForm((f) => ({ ...f, preferred_adapter: e.target.value }))}
            className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 text-cv-text"
          >
            <option value="">Auto-select best adapter</option>
            {adapters.map((a) => (
              <option key={a.interface_guid || a.ip_address} value={a.name}>
                {a.name} — {a.ip_address}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-cv-text-secondary mb-1">Application Port</label>
          <input
            type="number"
            value={form.port}
            onChange={(e) => setForm((f) => ({ ...f, port: Number(e.target.value) }))}
            className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 font-mono text-cv-text"
          />
        </div>

        {form.ip_mode === 'MANUAL' && (
          <div className="col-span-2">
            <label className="block text-cv-text-secondary mb-1">Manual Server IPv4 Address</label>
            <input
              value={form.server_ip}
              onChange={(e) => setForm((f) => ({ ...f, server_ip: e.target.value }))}
              placeholder="192.168.1.100"
              className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 font-mono text-cv-text"
            />
          </div>
        )}

        <div className="col-span-2">
          <label className="block text-cv-text-secondary mb-1">Authorized LAN Subnets (CIDR, comma-separated)</label>
          <input
            value={form.allowed_subnets}
            onChange={(e) => setForm((f) => ({ ...f, allowed_subnets: e.target.value }))}
            placeholder="192.168.1.0/24"
            className="w-full bg-cv-bg border border-cv-border rounded-lg px-3 py-2 font-mono text-cv-text"
          />
        </div>
      </div>

      {/* Security Toggles */}
      <div className="pt-2 border-t border-cv-border-subtle space-y-2.5 text-[13px]">
        <div className="flex items-center justify-between">
          <span className="text-[#f5e9e2]">Require Login (Recommended for LAN)</span>
          <button
            type="button"
            data-checked={form.require_login}
            onClick={() => setForm((f) => ({ ...f, require_login: !f.require_login }))}
            className="cv-switch"
          >
            <span className="cv-switch-thumb" />
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#f5e9e2]">Enable Offline HTTPS</span>
          <button
            type="button"
            data-checked={form.enable_https}
            onClick={() => setForm((f) => ({ ...f, enable_https: !f.enable_https }))}
            className="cv-switch"
          >
            <span className="cv-switch-thumb" />
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="pt-3 border-t border-cv-border-subtle flex items-center justify-between gap-2">
        <button
          onClick={handleTest}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cv-surface2 hover:bg-cv-elevated border border-cv-border text-[12px] text-[#f5e9e2]"
        >
          <Wifi className="w-3.5 h-3.5" /> Test Configuration
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cv-accent hover:bg-cv-accent-hover text-white text-[12px] font-medium disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Configuration'}
          </button>
          <button
            onClick={async () => {
              await handleSave();
              api.restartServer().catch(() => {});
              addToast({
                type: 'warning',
                title: 'Restart requested',
                description: 'Run Restart-CampusVision.bat to reconnect on the new address.',
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cv-surface2 hover:bg-cv-elevated border border-cv-border text-[12px] text-[#f5e9e2]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Apply &amp; Restart
          </button>
        </div>
      </div>
    </div>
  );
};
