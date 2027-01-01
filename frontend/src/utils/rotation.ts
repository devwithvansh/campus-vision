import type { Camera, SavedView, SlideshowConfig } from '../types';

export function sequence(source: Camera[], cfg: SlideshowConfig, views: SavedView[] = []) {
  const n = Math.max(1, cfg.camerasPerScreen);
  const slides: {cameras: Camera[], duration: number, view?: SavedView}[] = [];
  function add(cameras: Camera[], duration = cfg.intervalSeconds, view?: SavedView) {
    if (cameras.length) slides.push({cameras,duration,view});
  }
  function batches(list: Camera[], pins: Camera[] = []) {
    const slots = n-pins.length;
    if (!list.length || slots<=0) return add(pins.slice(0,n));
    for(let i=0;i<list.length;i+=slots) add([...pins,...list.slice(i,i+slots)]);
  }
  switch(cfg.mode){
    case 'single': source.forEach(c=>add([c])); break;
    case 'group':
      for(const group of new Set(source.map(c=>c.group_id))) batches(source.filter(c=>c.group_id===group));
      break;
    case 'random': {
      const list=[...source];
      for(let i=list.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [list[i],list[j]]=[list[j],list[i]];
      }
      batches(list);break;
    }
    case 'primary':
    case 'sliding': {
      let step=cfg.mode==='primary'?1:Math.min(n, Math.max(1,Math.floor(cfg.slideStep)));
      for(let i=0;i<source.length;i+=step) add([...source.slice(i),...source.slice(0,i)].slice(0,n));
      break;
    }
    case 'pinned': {
      const pinned=(c:Camera)=>cfg.pinnedCameraIds.includes(c.id);
      batches(source.filter(c=>!pinned(c)),source.filter(pinned)); break;
    }
    case 'playlist':
    case 'saved_view': {
      const items=cfg.mode==='playlist' ? cfg.playlist||[] : views.map(v=>({id:v.id,seconds:cfg.intervalSeconds}));
      for(const item of items){
        const view=views.find(v=>v.id===item.id);
        if(!view) continue;
        const ids:number[]=view.layout_configuration.tiles?.map((t:any)=>t.cameraId)??view.cameras.map(c=>c.camera_id);
        add([...new Set(ids)].map(id=>source.find(c=>c.id===id)).filter((c):c is Camera=>!!c),item.seconds,view);
      }
      break;
    }
    default: batches(source);
  }
  return slides;
}
