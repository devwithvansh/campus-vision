import Hls from 'hls.js';
function VerifiedPreview({url}:{url:string}){
  const ref=React.useRef<HTMLVideoElement>(null);
  const [error,setError]=React.useState(false);
  React.useEffect(()=>{
    const el=ref.current!;
    if(!Hls.isSupported()){el.src=url;return;}
    const h=new Hls({lowLatencyMode:true});
    h.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)setError(true)});
    h.loadSource(url); h.attachMedia(el);
    return ()=>h.destroy();
  },[url]);
  return error?<span>Preview unavailable or expired. Test again.</span>:<video controls muted autoPlay playsInline ref={ref} className="w-full h-full object-contain"/>;
}
import React, { useEffect, useState } from 'react';
import {
  X,
  Video,
  Network,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sliders,
  Maximize2,
  Plus,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import type { Camera, CameraGroup, CameraTestResult } from '../../types';
import { api } from '../../services/api';
import { useAppStore } from '../../stores/useAppStore';

interface Props {
  groups: CameraGroup[];
  onSaved: () => void;
}

const MANUFACTURERS = [
  'Hikvision',
  'Dahua',
  'CP Plus',
  'Axis',
  'Uniview',
  'Generic ONVIF',
  'Generic RTSP',
  'Custom IP Camera',
];

const DEFAULT_PATHS: Record<string, { main: string; sub: string }> = {
  Hikvision: { main: '/Streaming/Channels/101', sub: '/Streaming/Channels/102' },
  Dahua: { main: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1' },
  'CP Plus': { main: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1' },
  Axis: { main: '/axis-media/media.amp?camera=1', sub: '/axis-media/media.amp?camera=1&resolution=640x360' },
  Uniview: { main: '/unicast/c1/s0/live', sub: '/unicast/c1/s1/live' },
  'Generic ONVIF': { main: '/stream1', sub: '/stream2' },
  'Generic RTSP': { main: '/stream1', sub: '/stream2' },
  'Custom IP Camera': { main: '/live', sub: '/live_sub' },
};

export const AddCameraModal: React.FC<Props> = ({ groups, onSaved }) => {
  const {
    addCameraModalOpen,
    setAddCameraModalOpen,
    editingCamera,
    setEditingCamera,
    addToast,
  } = useAppStore();

  const isOpen = addCameraModalOpen || editingCamera !== null;
  const isEdit = editingCamera !== null;

  const [tab, setTab] = useState<'quick' | 'advanced'>('quick');
  const [showPass, setShowPass] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<CameraTestResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    camera_name: '',
    ip_address: '',
    manufacturer: 'Hikvision',
    group_id: '' as string | number,
    username: '',
    password: '',
    protocol: 'RTSP',
    rtsp_port: 554,
    onvif_port: 80,
    channel: 1,
    transport: 'TCP',
    main_stream_path: '/Streaming/Channels/101',
    sub_stream_path: '/Streaming/Channels/102',
    preferred_profile: 'auto',
    connection_timeout: 10,
    auto_reconnect: true,
    custom_stream_url: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setTestResult(null);
    setShowPass(false);
    if (editingCamera) {
      setForm({
        camera_name: editingCamera.camera_name,
        ip_address: editingCamera.ip_address,
        manufacturer: editingCamera.manufacturer || 'Hikvision',
        group_id: editingCamera.group_id ?? '',
        username: editingCamera.username_hint || '',
        password: '',
        protocol: editingCamera.protocol || 'RTSP',
        rtsp_port: editingCamera.rtsp_port || 554,
        onvif_port: editingCamera.onvif_port || 80,
        channel: editingCamera.channel || 1,
        transport: editingCamera.transport || 'TCP',
        main_stream_path: editingCamera.main_stream_path || '/Streaming/Channels/101',
        sub_stream_path: editingCamera.sub_stream_path || '/Streaming/Channels/102',
        preferred_profile: editingCamera.preferred_profile || 'auto',
        connection_timeout: editingCamera.connection_timeout || 10,
        auto_reconnect: editingCamera.auto_reconnect ?? true,
        custom_stream_url: '',
      });
    } else {
      setForm({
        camera_name: '',
        ip_address: '',
        manufacturer: 'Hikvision',
        group_id: groups[0]?.id ?? '',
        username: '',
        password: '',
        protocol: 'RTSP',
        rtsp_port: 554,
        onvif_port: 80,
        channel: 1,
        transport: 'TCP',
        main_stream_path: '/Streaming/Channels/101',
        sub_stream_path: '/Streaming/Channels/102',
        preferred_profile: 'auto',
        connection_timeout: 10,
        auto_reconnect: true,
        custom_stream_url: '',
      });
    }
    if(!editingCamera && location.search==='?webcam=1'){
      setForm(f=>({...f,ip_address:'127.0.0.1',camera_name:'HP TrueVision HD Camera',manufacturer:'Generic RTSP',rtsp_port:8554,main_stream_path:'/webcam',sub_stream_path:'/webcam'}))
    }
  }, [isOpen, editingCamera, groups.length]);

  useEffect(()=>{
    setTestResult(null);
  },[form.ip_address,form.username,form.password,form.rtsp_port,form.protocol,form.transport]);
  if (!isOpen) return null;

  const close = () => {
    setAddCameraModalOpen(false);
    setEditingCamera(null);
    if(location.search==="?webcam=1") history.replaceState(null,"",location.pathname);
  };

  const handleManufacturerChange = (mfg: string) => {
    const preset = DEFAULT_PATHS[mfg] || DEFAULT_PATHS['Generic RTSP'];
    setForm((f) => ({
      ...f,
      manufacturer: mfg,
      main_stream_path: preset.main,
      sub_stream_path: preset.sub,
    }));
  };

  const handleTestConnection = async () => {
    if (!form.ip_address.trim()) {
      setErrorMsg('Please enter the camera IP address first.');
      return;
    }
    setErrorMsg('');
    setTesting(true);
    setTestResult(null);
    try {
      const res = editingCamera?.has_credentials && !form.password && form.ip_address===editingCamera.ip_address && form.rtsp_port===editingCamera.rtsp_port && form.main_stream_path===editingCamera.main_stream_path
        ? await api.testExistingCamera(editingCamera.id) : await api.testCameraConfig({
        ip_address: form.ip_address.trim(),
        camera_name: form.camera_name.trim(),
        manufacturer: form.manufacturer,
        username: form.username,
        password: form.password,
        protocol: form.protocol,
        rtsp_port: Number(form.rtsp_port) || 554,
        onvif_port: Number(form.onvif_port) || 80,
        channel: Number(form.channel) || 1,
        main_stream_path: tab==='quick' && form.manufacturer==='Hikvision' ? '' : form.main_stream_path,
        sub_stream_path: tab==='quick' && form.manufacturer==='Hikvision' ? '' : form.sub_stream_path,
        custom_stream_url: form.custom_stream_url || undefined,
        transport: form.transport,
        connection_timeout: Number(form.connection_timeout) || 10,
      });
      setTestResult(res);
      if (res.success && res.main_stream_path) {
        setForm((f) => ({
          ...f,
          main_stream_path: res.main_stream_path || f.main_stream_path,
          sub_stream_path: res.sub_stream_path || f.sub_stream_path,
          manufacturer: res.detected_manufacturer || f.manufacturer,
        }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!form.ip_address.trim()) {
      setErrorMsg('Camera IP address is required.');
      return;
    }
    if(!isEdit && !testResult?.success && !confirm('Video has not been verified. Save this configuration anyway?'))return;
    setSaving(true);
    setErrorMsg('');
    try {
      const payload: Record<string, any> = {
        camera_name: form.camera_name.trim() || `Camera ${form.ip_address.trim()}`,
        ip_address: form.ip_address.trim(),
        manufacturer: form.manufacturer,
        group_id: form.group_id === '' ? null : Number(form.group_id),
        protocol: form.protocol,
        rtsp_port: Number(form.rtsp_port) || 554,
        onvif_port: Number(form.onvif_port) || 80,
        channel: Number(form.channel) || 1,
        main_stream_path: form.main_stream_path.trim(),
        sub_stream_path: form.sub_stream_path.trim(),
        preferred_profile: form.preferred_profile,
        transport: form.transport,
        connection_timeout: Number(form.connection_timeout) || 10,
        auto_reconnect: form.auto_reconnect,
        custom_stream_url: form.custom_stream_url.trim() || undefined,
        resolution: testResult?.detected_resolution || '',
        codec: testResult?.detected_codec || '',
        fps: testResult?.detected_fps || undefined,
      };
      if (form.username) payload.username = form.username;
      if (form.password) payload.password = form.password;

      if (isEdit && editingCamera) {
        await api.updateCamera(editingCamera.id, payload);
        addToast({ type: 'success', title: 'Camera updated', description: payload.camera_name });
      } else {
        await api.createCamera(payload);
        addToast({ type: 'success', title: 'Camera added', description: payload.camera_name });
      }
      onSaved();
      close();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save camera.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-4">
      <div className="w-full max-w-[920px] bg-[#0D131C] border border-[#25303D] rounded-[16px] shadow-[0_32px_80px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 pt-5 pb-3 flex items-start justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-[10px] bg-[#1E7CF5] flex items-center justify-center text-white shadow-md">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-[#F1F5F9] leading-tight">
                {isEdit ? 'Edit Camera' : 'Add Camera'}
              </h2>
              <p className="text-[13px] text-[#94A3B8] mt-0.5">
                {isEdit
                  ? 'Update IP camera configuration and stream settings.'
                  : 'Connect an IP camera to Campus Vision.'}
              </p>
            </div>
          </div>
          <button
            onClick={close}
            className="p-1.5 text-[#94A3B8] hover:text-white rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-[#1A2430] flex items-center gap-7">
          <button
            onClick={() => setTab('quick')}
            className={`relative py-2.5 text-[14px] font-medium transition-colors ${
              tab === 'quick' ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            Quick Setup
            {tab === 'quick' && (
              <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1E7CF5] rounded-t" />
            )}
          </button>
          <button
            onClick={() => setTab('advanced')}
            className={`relative py-2.5 text-[14px] font-medium transition-colors ${
              tab === 'advanced' ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#CBD5E1]'
            }`}
          >
            Advanced Setup
            {tab === 'advanced' && (
              <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1E7CF5] rounded-t" />
            )}
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="mb-4 flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#EF5350]/10 border border-[#EF5350]/30 text-[13px] text-[#FCA5A5]">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#EF5350]" />
              {errorMsg}
            </div>
          )}

          {tab === 'quick' ? (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_1.05fr] gap-7">
              {/* Left Form */}
              <div className="space-y-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#E2E8F0] mb-1.5">
                    IP address <span className="text-[#3B82F6]">*</span>
                  </label>
                  <div className="relative">
                    <Network className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={form.ip_address}
                      onChange={(e) => setForm((f) => ({ ...f, ip_address: e.target.value }))}
                      placeholder="192.168.1.125"
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg pl-9 pr-3 py-2.5 text-[14px] font-mono text-[#F1F5F9] placeholder-[#8292A6] focus:outline-none focus:border-[#1E7CF5]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#E2E8F0] mb-1.5">
                    Camera name
                  </label>
                  <input
                    value={form.camera_name}
                    onChange={(e) => setForm((f) => ({ ...f, camera_name: e.target.value }))}
                    placeholder="West Gate Entry"
                    className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3.5 py-2.5 text-[14px] text-[#F1F5F9] placeholder-[#8292A6] focus:outline-none focus:border-[#1E7CF5]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-medium text-[#E2E8F0] mb-1.5">
                      Username
                    </label>
                    <input
                      value={form.username}
                      onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                      placeholder="operator"
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3.5 py-2.5 text-[13px] text-[#F1F5F9] placeholder-[#8292A6] focus:outline-none focus:border-[#1E7CF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#E2E8F0] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder={isEdit && editingCamera?.has_credentials ? '••••••••' : 'Enter password'}
                        className="w-full bg-[#080C12] border border-[#25303D] rounded-lg pl-3.5 pr-9 py-2.5 text-[13px] text-[#F1F5F9] placeholder-[#8292A6] focus:outline-none focus:border-[#1E7CF5]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#E2E8F0] mb-1.5">
                    Camera group
                  </label>
                  <div className="relative">
                    <select
                      value={form.group_id}
                      onChange={(e) => setForm((f) => ({ ...f, group_id: e.target.value }))}
                      className="w-full appearance-none bg-[#080C12] border border-[#25303D] rounded-lg px-3.5 py-2.5 text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                    >
                      <option value="">Ungrouped</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.group_name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none w-4 h-4 text-[#94A3B8] absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              {/* Right Live Preview & Real Connection Test Status */}
              <div className="flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[14px] font-medium text-[#F1F5F9]">Live preview</span>
                  {testResult && (
                    <span
                      className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${
                        testResult.success ? 'text-[#22C58B]' : 'text-[#EF5350]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          testResult.success ? 'bg-[#22C58B]' : 'bg-[#EF5350]'
                        }`}
                      />
                      {testResult.success ? 'Connected' : 'Connection Failed'}
                    </span>
                  )}
                </div>

                <div className="relative aspect-video rounded-[10px] overflow-hidden bg-[#05080C] border border-[#25303D] flex items-center justify-center">
                  {testing ? (
                    <div className="flex flex-col items-center gap-2 text-[#94A3B8]">
                      <Loader2 className="w-7 h-7 animate-spin text-[#1E7CF5]" />
                      <span className="text-[12px]">Probing camera stream...</span>
                    </div>
                  ) : testResult?.success && testResult.preview_url ? (
                    <VerifiedPreview key={testResult.preview_url} url={testResult.preview_url}/>
                  ) : testResult && !testResult.success ? (
                    <div className="w-full h-full flex flex-col items-center justify-center px-5 text-center">
                      <AlertCircle className="w-8 h-8 text-[#EF5350] mb-2" />
                      <div className="text-[13px] font-medium text-[#F8FAFC]">
                        {testResult.error_code.replace(/_/g, ' ')}
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">
                        {testResult.message}
                      </p>
                    </div>
                  ) : (
                    <div className="text-center px-6">
                      <Video className="w-9 h-9 text-[#334155] mx-auto mb-2" />
                      <p className="text-[12px] text-[#64748B]">
                        Enter the camera IP address and click <strong className="text-[#94A3B8]">Test Connection</strong> to probe ONVIF &amp; RTSP profiles.
                      </p>
                    </div>
                  )}
                </div>

                {/* Metadata & Stage Results */}
                {testResult && (
                  <div className="mt-3 space-y-2">
                    <div className="text-[12px] font-mono text-[#94A3B8] flex items-center gap-2 flex-wrap">
                      <span>{testResult.detected_manufacturer || form.manufacturer}</span>
                      {testResult.detected_resolution && (
                        <>
                          <span>•</span>
                          <span>{testResult.detected_resolution}</span>
                        </>
                      )}
                      {testResult.detected_codec && (
                        <>
                          <span>•</span>
                          <span>{testResult.detected_codec}</span>
                        </>
                      )}
                      {testResult.detected_fps && (
                        <>
                          <span>•</span>
                          <span>{testResult.detected_fps} fps</span>
                        </>
                      )}
                    </div>
                    <div
                      className={`flex items-center gap-2 text-[13px] font-medium ${
                        testResult.success ? 'text-[#22C58B]' : 'text-[#EF5350]'
                      }`}
                    >
                      {testResult.success ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{testResult.success ? 'Connection successful' : testResult.message}</span>
                    </div>
                    {testResult.stages.length > 0 && (
                      <div className="pt-1 space-y-1">
                        {testResult.stages.map((st) => (
                          <div key={st.key} className="flex items-center justify-between text-[11px]">
                            <span className="text-[#94A3B8]">{st.label}</span>
                            <span
                              className={`font-mono ${
                                st.status === 'ok'
                                  ? 'text-[#22C58B]'
                                  : st.status === 'error'
                                  ? 'text-[#EF5350]'
                                  : 'text-[#64748B]'
                              }`}
                            >
                              {st.detail || st.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Advanced Setup — Matches Screenshot 4 exactly */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
              {/* Left: Camera details */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F1F5F9] pb-1">
                  <Video className="w-4 h-4 text-[#1E7CF5]" />
                  Camera details
                </div>

                <div>
                  <label className="block text-[12px] text-[#CBD5E1] mb-1">Camera name</label>
                  <input
                    value={form.camera_name}
                    onChange={(e) => setForm((f) => ({ ...f, camera_name: e.target.value }))}
                    className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] text-[#CBD5E1] mb-1">
                    IP address or hostname
                  </label>
                  <input
                    value={form.ip_address}
                    onChange={(e) => setForm((f) => ({ ...f, ip_address: e.target.value }))}
                    className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] font-mono text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Manufacturer</label>
                    <select
                      value={form.manufacturer}
                      onChange={(e) => handleManufacturerChange(e.target.value)}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                    >
                      {MANUFACTURERS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Camera group</label>
                    <select
                      value={form.group_id}
                      onChange={(e) => setForm((f) => ({ ...f, group_id: e.target.value }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                    >
                      <option value="">Ungrouped</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.group_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Username</label>
                    <input
                      value={form.username}
                      onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Password</label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder={isEdit && editingCamera?.has_credentials ? '••••••••' : ''}
                        className="w-full bg-[#080C12] border border-[#25303D] rounded-lg pl-3 pr-8 py-2 text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                      >
                        {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">ONVIF port</label>
                    <input
                      type="number"
                      value={form.onvif_port}
                      onChange={(e) => setForm((f) => ({ ...f, onvif_port: Number(e.target.value) }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] font-mono text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Channel</label>
                    <input
                      type="number"
                      min={1}
                      value={form.channel}
                      onChange={(e) => setForm((f) => ({ ...f, channel: Number(e.target.value) }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] font-mono text-[#F1F5F9] focus:outline-none focus:border-[#1E7CF5]"
                    />
                  </div>
                </div>
              </div>

              {/* Right: Stream settings */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F1F5F9] pb-1">
                  <Sliders className="w-4 h-4 text-[#1E7CF5]" />
                  Stream settings
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Protocol</label>
                    <select
                      value={form.protocol}
                      onChange={(e) => setForm((f) => ({ ...f, protocol: e.target.value }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-2.5 py-2 text-[13px] text-[#F1F5F9]"
                    >
                      <option value="RTSP">RTSP</option>
                      <option value="RTSPS">RTSPS</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">RTSP port</label>
                    <input
                      type="number"
                      value={form.rtsp_port}
                      onChange={(e) => setForm((f) => ({ ...f, rtsp_port: Number(e.target.value) }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-2.5 py-2 text-[13px] font-mono text-[#F1F5F9]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Transport</label>
                    <select
                      value={form.transport}
                      onChange={(e) => setForm((f) => ({ ...f, transport: e.target.value }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-2.5 py-2 text-[13px] text-[#F1F5F9]"
                    >
                      <option value="TCP">TCP</option>
                      <option value="UDP">UDP</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] text-[#CBD5E1] mb-1">Main stream path</label>
                  <input
                    onPaste={e=>{
                      const text=e.clipboardData.getData('text').trim();
                      if(!/^rtsps?:/i.test(text))return;
                      e.preventDefault();
                      try{
                        const u=new URL(text);
                        if(u.username||u.password)throw Error();
                        setForm(f=>({...f,ip_address:u.hostname,protocol:u.protocol==='rtsp:'?'RTSP':'RTSPS',rtsp_port:Number(u.port||554),main_stream_path:u.pathname+u.search,sub_stream_path:u.pathname+u.search}));
                        setTestResult(null)
                      }catch{setErrorMsg('Paste an RTSP URL without credentials. Enter credentials separately.')}
                    }}
                    title="Paste an RTSP URL without credentials to fill the host and port"
                    value={form.main_stream_path}
                    onChange={(e) => setForm((f) => ({ ...f, main_stream_path: e.target.value }))}
                    className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] font-mono text-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] text-[#CBD5E1] mb-1">Substream path</label>
                  <input
                    value={form.sub_stream_path}
                    onChange={(e) => setForm((f) => ({ ...f, sub_stream_path: e.target.value }))}
                    className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] font-mono text-[#F1F5F9]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Stream quality</label>
                    <select
                      value={form.preferred_profile}
                      onChange={(e) => setForm((f) => ({ ...f, preferred_profile: e.target.value }))}
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] text-[#F1F5F9]"
                    >
                      <option value="auto">Auto</option>
                      <option value="main">Main Stream</option>
                      <option value="sub">Substream</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#CBD5E1] mb-1">Timeout (seconds)</label>
                    <input
                      type="number"
                      min={2}
                      max={120}
                      value={form.connection_timeout}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, connection_timeout: Number(e.target.value) }))
                      }
                      className="w-full bg-[#080C12] border border-[#25303D] rounded-lg px-3 py-2 text-[13px] font-mono text-[#F1F5F9]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#E2E8F0]">Auto reconnect</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.auto_reconnect}
                    data-checked={form.auto_reconnect}
                    onClick={() => setForm((f) => ({ ...f, auto_reconnect: !f.auto_reconnect }))}
                    className="cv-switch"
                  >
                    <span className="cv-switch-thumb" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#0A0F17] border-t border-[#1A2430] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-2 bg-[#111923] hover:bg-[#17212D] border border-[#25303D] text-[#F1F5F9] text-[13px] font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            {tab === 'advanced' && testResult && (
              <span
                className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${
                  testResult.success ? 'text-[#22C58B]' : 'text-[#EF5350]'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertCircle className="w-4 h-4" />
                )}
                {testResult.success ? 'Connected' : 'Failed'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={close}
              className="bg-[#111923] hover:bg-[#17212D] border border-[#25303D] text-[#E2E8F0] text-[13px] font-medium px-5 py-2 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-[13px] font-medium px-5 py-2 rounded-lg transition-colors disabled:opacity-60"
            >
              {!isEdit && <Plus className="w-4 h-4 stroke-[2.5]" />}
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Camera'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
