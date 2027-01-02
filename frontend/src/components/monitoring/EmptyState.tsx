import { Plus, Upload, PlayCircle, Cctv } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

export function EmptyState() {
  const { setAddCameraModalOpen, setBulkImportOpen, setDemoMode } = useAppStore();
  return <div className="welcome">
    <section>
      <div className="welcome-scene">
        <div className="focus-icon"><Cctv size={32}/></div>
      </div>
      <div className="welcome-body">
        <div className="eyebrow">Live monitoring</div>
        <h1>Connect your first camera</h1>
        <p>Enter a camera IP address or import a list of cameras.</p>
        <div className="welcome-actions">
          <button className="action" onClick={()=>setAddCameraModalOpen(true)}><Plus size={17}/>Add Camera</button>
          <button className="outline-btn" onClick={()=>setBulkImportOpen(true)}><Upload size={16}/>Import Cameras</button>
        </div>
        <button className="launch-demo" onClick={()=>setDemoMode(true,24)}><PlayCircle size={16}/>Launch Demo Mode · 24 simulated feeds</button>
      </div>
    </section>
  </div>;
}
