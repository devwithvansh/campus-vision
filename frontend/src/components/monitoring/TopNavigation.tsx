import { Bookmark, Cctv, LayoutGrid, Maximize2, Plus, Settings, ShieldCheck, Camera } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useAppStore } from '../../stores/useAppStore';
import { useClock } from '../../hooks/useClock';
import type { ActiveTab } from '../../types';

const sections = [
  ['live', 'Live View', LayoutGrid], ['cameras', 'Cameras', Cctv],
  ['views', 'Saved Views', Bookmark],
] as const;

interface Props {
  onlineCount: number;
  totalCount: number;
  onFullscreen: () => void;
}

export function TopNavigation({ onlineCount, totalCount, onFullscreen }: Props) {
  const {activeTab,setActiveTab,setAddCameraModalOpen,setSettingsOpen, demoMode, setDemoMode} = useAppStore();
  const { time, date } = useClock();
  function navigate(tab: ActiveTab) {
    useAppStore.setState({layoutSelectorOpen:false, selectCamerasOpen:false, slideshowSettingsOpen:false});
    setActiveTab(tab);
  }
  return (
    <header className="command-header">
      <button className="masthead" onClick={()=>navigate('live')} aria-label="Chakra SRE Campus View home">
        <span className="ridge" aria-hidden="true"/><span className="ridge east" aria-hidden="true"/>
        <span className="wordmark">
          <BrandLogo size={44}/>
          <span>CHAKRA SRE <b>CAMPUS VIEW</b>
            <small>Live camera monitoring</small>
          </span>
        </span>
      </button>
      <div className="command-line">
        <nav aria-label="Main navigation">
          {sections.map(([id,label,Icon]) => (
            <button key={id} onClick={()=>navigate(id)}
              aria-current={activeTab===id || (id==='views' && activeTab==='builder') ? 'page' : undefined}>
              <Icon size={16}/>{label}
            </button>
          ))}
        </nav>
        <div className="command-tools">
          {demoMode && <button className="demo-exit" onClick={()=>{setDemoMode(false);navigate('live')}}>Exit demo</button>}
          <span className="online-count"><i className={onlineCount ? 'lit' : ''}/>{onlineCount}/{totalCount} Online</span>
          <button className="action" onClick={()=>setAddCameraModalOpen(true)} aria-label="Add Camera"><Plus size={16}/><span>Add Camera</span></button>
          <button title="Settings" aria-label="Settings" onClick={()=>setSettingsOpen(true)}><Settings size={17}/></button>
          <button title="Fullscreen" aria-label="Fullscreen" onClick={onFullscreen}><Maximize2 size={16}/></button>
          <time title={date}>{time}</time>
        </div>
      </div>
    </header>
  );
}

export function CommandFooter({ user, demo }: { user?: string; demo: boolean }) {
  const {date} = useClock();
  return <footer className="command-footer">
    <ShieldCheck size={13}/> {user || 'Local session'}
    <span className="footer-rule"/>
    <span className="footer-name">CHAKRA SRE <span> / </span> CAMPUS VIEW</span>
    <span className="footer-rule"/>
    {demo && <strong><Camera size={12}/> Simulated feeds</strong>}{date}
  </footer>;
}
