import {api} from '../../services/api';
import type {SavedView} from '../../types';
import React, { useState } from 'react';
import { PlaySquare, X, Minus, Plus, ChevronDown, Pin, Play } from 'lucide-react';
import type { Camera, SlideshowMode } from '../../types';
import { useAppStore } from '../../stores/useAppStore';

interface Props {
  cameras: Camera[]; views: SavedView[];
}

export const SlideshowSettingsDrawer: React.FC<Props> = ({ cameras,views }) => {
  const {
    slideshowSettingsOpen,
    setSlideshowSettingsOpen,
    slideshow,
    updateSlideshow,
    startSlideshow,
    addToast,
  } = useAppStore();

  const [pinPickerOpen, setPinPickerOpen] = useState(false);

  const [presets,setPresets]=useState<Record<string,any>[]>([]);
  const [seconds,setSeconds]=useState(15);
  const {selectedCameraIds,setSelectedCameraIds,activeGroupFilter,setActiveGroupFilter,demoMode}=useAppStore();
  const reload=()=>api.listSlideshows().then(setPresets).catch(()=>addToast({type:'error',title:'Cannot load presets'}));
  React.useEffect(()=>{if(slideshowSettingsOpen)void reload()},[slideshowSettingsOpen]);
  async function save(){
    const name=window.prompt('Preset name')?.trim();
    if(!name)return;
    try{
      await api.createSlideshow({playlist_name:name,rotation_mode:slideshow.mode,rotation_interval:slideshow.intervalSeconds,
        cameras_per_screen:slideshow.camerasPerScreen,transition_type:slideshow.transition,repeat_enabled:slideshow.loop,
        skip_offline:slideshow.skipOffline,configuration:{slideshow,selectedCameraIds,activeGroupFilter,demoMode}});
      addToast({type:'success',title:'Slideshow preset saved'}); await reload();
    }catch(e){addToast({type:'error',title:String(e)})}
  }
  if (!slideshowSettingsOpen) return null;

  const pinnedCams = cameras.filter((c) => slideshow.pinnedCameraIds.includes(c.id));
  const unpinnedCams = cameras.filter((c) => !slideshow.pinnedCameraIds.includes(c.id));
  const rotatingCount = Math.max(0, slideshow.camerasPerScreen - pinnedCams.length);

  return (
    <aside className="fixed command-drawer right-0 bottom-0 z-50 w-[400px] max-w-full bg-cv-surface border-l border-cv-border shadow-2xl flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-cv-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <PlaySquare className="w-5 h-5 text-[#ff9485]" />
          <h2 className="text-[18px] font-semibold text-cv-text">Slideshow Settings</h2>
        </div>
        <button
          onClick={() => setSlideshowSettingsOpen(false)}
          className="p-1 text-cv-text-secondary hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <select aria-label="Load preset" className="w-full bg-[#22191b] p-2 text-sm" value="" onChange={e=>{
          const c=presets.find(p=>String(p.id)===e.target.value)?.configuration;
          if(c?.slideshow){setSelectedCameraIds(c.selectedCameraIds);setActiveGroupFilter(c.activeGroupFilter);updateSlideshow({...c.slideshow,enabled:false,currentSlide:0})}
        }}><option value="">Load saved preset…</option>{presets.filter(p=>!!p.configuration?.demoMode===demoMode).map(p=><option key={p.id} value={p.id}>{p.playlist_name}</option>)}</select>
        <div className="grid grid-cols-[1fr_140px] gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
              Camera source
            </label>
            <div className="relative">
              <select
                value={slideshow.source}
                onChange={(e) => updateSlideshow({ source: e.target.value as any })}
                className="w-full appearance-none bg-cv-bg border border-cv-border rounded-lg pl-3 pr-8 py-2 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
              >
                <option value="all">All cameras ({cameras.length})</option>
                <option value="selected">Selected cameras</option>
                <option value="group">Active group</option>
              </select>
              <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
              Cameras per screen
            </label>
            <div className="flex items-center justify-between bg-cv-bg border border-cv-border rounded-lg px-1 py-1">
              <button
                onClick={() =>
                  updateSlideshow({ camerasPerScreen: Math.max(1, slideshow.camerasPerScreen - 1) })
                }
                className="p-1.5 text-[#e9dad4] hover:bg-cv-elevated rounded"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[13px] text-cv-text">
                {slideshow.camerasPerScreen}
              </span>
              <button
                onClick={() =>
                  updateSlideshow({ camerasPerScreen: Math.min(64, slideshow.camerasPerScreen + 1) })
                }
                className="p-1.5 text-[#e9dad4] hover:bg-cv-elevated rounded"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
            Rotation mode
          </label>
          <div className="relative">
            <Pin className="w-3.5 h-3.5 text-cv-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={slideshow.mode}
              onChange={(e) => updateSlideshow({ mode: e.target.value as SlideshowMode })}
              className="w-full appearance-none bg-cv-bg border border-cv-border rounded-lg pl-9 pr-8 py-2 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
            >
              <option value="pinned">Pinned camera rotation</option>
              <option value="batch">Batch rotation</option>
              <option value="single">Single camera rotation</option>
              <option value="sliding">Sliding window rotation</option>
              <option value="primary">Primary camera rotation</option>
              <option value="random">Random rotation</option>
              <option value="group">Group rotation</option>
              <option value="saved_view">Saved views</option><option value="playlist">Custom playlist</option>
            </select>
            <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {slideshow.mode==='sliding'&&<label>Advance by <input type="number" className="w-16 bg-cv-elevated" value={slideshow.slideStep} onChange={e=>updateSlideshow({slideStep:Math.min(slideshow.camerasPerScreen,Math.max(1,+e.target.value))})}/></label>}
        {slideshow.mode==='playlist'&&<div className="text-sm space-y-2">
          <label>Seconds per new item <input className="bg-cv-elevated w-20" type="number" value={seconds} onChange={e=>setSeconds(Math.max(3,Math.min(3600,+e.target.value)))}/></label>
          <select value="" className="w-full bg-cv-elevated p-2" onChange={e=>updateSlideshow({playlist:[...slideshow.playlist||[],{id:Number(e.target.value),seconds}]})}>
            <option value="">Add saved view…</option>{views.map(v=><option key={v.id} value={v.id}>{v.view_name}</option>)}
          </select>
          {slideshow.playlist?.map((item,i,list)=><div key={i}>{views.find(v=>v.id===item.id)?.view_name} · {item.seconds}s
            <button className="ml-3" disabled={!i} onClick={()=>{const copy=[...list];copy.splice(i,1);copy.splice(i-1,0,item);updateSlideshow({playlist:copy})}}>↑ Move up</button>
            <button className="ml-3" onClick={()=>updateSlideshow({playlist:list.filter((_,k)=>k!==i)})}>Remove</button></div>)}
        </div>}
        {slideshow.mode==='pinned'&&<>
        <div className="bg-[#171316] border border-[#493036] rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-cv-text">Pinned Cameras</span>
            <button
              onClick={() => setPinPickerOpen((v) => !v)}
              className="text-[12px] font-medium text-[#ff9485] hover:text-[#ffccaa]"
            >
              + Add
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {pinnedCams.map((cam) => (
              <span
                key={cam.id}
                className="inline-flex items-center gap-1.5 bg-cv-surface2 border border-cv-border rounded-full px-3 py-1 text-[12px] text-[#f5e9e2]"
              >
                <Pin className="w-3 h-3 text-[#ff9485] fill-cv-accent" />
                {cam.camera_name}
                <button
                  onClick={() =>
                    updateSlideshow({
                      pinnedCameraIds: slideshow.pinnedCameraIds.filter((id) => id !== cam.id),
                    })
                  }
                  className="text-cv-text-secondary hover:text-white ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {pinnedCams.length === 0 && (
              <span className="text-[12px] text-cv-muted">No pinned cameras yet</span>
            )}
          </div>

          {pinPickerOpen && unpinnedCams.length > 0 && (
            <div className="max-h-32 overflow-y-auto bg-cv-bg border border-cv-border rounded-lg p-1 space-y-0.5">
              {unpinnedCams.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    updateSlideshow({
                      pinnedCameraIds: [...slideshow.pinnedCameraIds, c.id],
                    });
                    setPinPickerOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-[12px] text-[#e9dad4] hover:bg-cv-elevated rounded"
                >
                  {c.camera_name}
                </button>
              ))}
            </div>
          )}

          <p className="text-[11px] text-cv-text-secondary">
            {pinnedCams.length} {pinnedCams.length === 1 ? 'camera stays' : 'cameras stay'} visible
            while {rotatingCount} rotate.
          </p>
        </div>

        {/* Interval & Transition */}
        </>}
        <label className="text-sm">Custom interval (seconds) <input type="number" min="3" max="3600" className="bg-cv-elevated p-1 w-20" value={slideshow.intervalSeconds} onChange={e=>updateSlideshow({intervalSeconds:Math.min(3600,Math.max(3,+e.target.value))})}/></label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
              Rotation interval
            </label>
            <div className="relative">
              <select
                value={slideshow.intervalSeconds}
                onChange={(e) => {
                  const sec = Number(e.target.value);
                  updateSlideshow({ intervalSeconds: sec, remainingSeconds: sec });
                }}
                className="w-full appearance-none bg-cv-bg border border-cv-border rounded-lg pl-3 pr-8 py-2 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
              >
                <option value={3}>3 seconds</option>
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={20}>20 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={45}>45 seconds</option>
                <option value={60}>1 minute</option>
                <option value={120}>2 minutes</option>
                <option value={300}>5 minutes</option>
              </select>
              <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
              Transition
            </label>
            <div className="relative">
              <select
                value={slideshow.transition}
                onChange={(e) => updateSlideshow({ transition: e.target.value as any })}
                className="w-full appearance-none bg-cv-bg border border-cv-border rounded-lg pl-3 pr-8 py-2 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
              >
                <option value="crossfade">Crossfade</option>
                <option value="fade">Subtle Fade</option>
                <option value="instant">Instant Cut</option>
              </select>
              <ChevronDown className="pointer-events-none w-4 h-4 text-cv-text-secondary absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>

        {/* Toggle options */}
        <div className="pt-2 space-y-3 border-t border-cv-border-subtle">
          {[
            {
              key: 'skipOffline',
              label: 'Skip offline cameras',
              val: slideshow.skipOffline,
            },
            {
              key: 'pauseOnInteraction',
              label: 'Pause on interaction',
              val: slideshow.pauseOnInteraction,
            },
            {
              key: 'loop',
              label: 'Loop slideshow',
              val: slideshow.loop,
            },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between">
              <span className="text-[13px] text-[#f5e9e2]">{item.label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={item.val}
                data-checked={item.val}
                onClick={() => updateSlideshow({ [item.key]: !item.val } as any)}
                className="cv-switch"
              >
                <span className="cv-switch-thumb" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="p-4 bg-[#22191b] border-t border-cv-border-subtle flex items-center gap-3">
        <button
          onClick={save}
          className="flex-1 py-2.5 rounded-lg bg-cv-surface2 hover:bg-cv-elevated border border-cv-border text-[13px] font-medium text-[#f5e9e2] transition-colors"
        >
          Save preset
        </button>
        <button
          onClick={startSlideshow}
          className="flex-[1.4] inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium transition-colors"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Start Slideshow
        </button>
      </div>
    </aside>
  );
};
