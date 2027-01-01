import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import type { Camera, FitMode } from '../../types';
import { api } from '../../services/api';
import { DemoSceneCanvas } from './DemoSceneCanvas';

interface Props {
  camera: Camera;
  fitMode: FitMode;
  profile?: 'main' | 'sub';
  onStatusChange?: (state: 'connecting' | 'playing' | 'error') => void;
}

/**
 * Dual-protocol live video player:
 * 1. Preferred: WebRTC WHEP playback via MediaMTX gateway (low latency, <1s on healthy LAN).
 * 2. Fallback: HLS.js playback via MediaMTX HLS endpoint.
 * 3. Demo Mode: clearly labeled local simulated canvas feed.
 */
export const CameraStreamPlayer: React.FC<Props> = ({
  camera,
  fitMode,
  profile = 'sub',
  onStatusChange,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<'webrtc' | 'hls' | 'fallback'>('webrtc');

  const [retry,setRetry]=useState(0);
  const objectFitClass =
    fitMode === 'fill' ? 'object-cover' : fitMode === 'original' ? 'object-none' : 'object-contain';

  useEffect(() => {
    if (camera.is_demo) {
      onStatusChange?.('playing');
      return;
    }

    let disposed = false;
    let last=0,progress=Date.now();
    const video=videoRef.current!;
    const watchdog=window.setInterval(()=>{
      if(video.currentTime>last && video.videoWidth>0){progress=Date.now();last=video.currentTime;return}
      if(Date.now()-progress>12000){
        setMode('fallback');onStatusChange?.('error');
        if(camera.auto_reconnect!==false)setRetry(n=>n+1);
      }
    },1500);
    let pc: RTCPeerConnection | null = null;
    let hls: Hls | null = null;

    const startStream = async () => {
      onStatusChange?.('connecting');
      try {
        const urls = await api.getStreamUrls(camera.id, retry%2?'main':profile);
        if (disposed) return;

        if (!urls.gateway_running || !urls.registered) {
          setMode('fallback');
          onStatusChange?.('error');
          return;
        }

        // Attempt WebRTC WHEP first
        try {
          pc = new RTCPeerConnection({ iceServers: [] });
          pc.addTransceiver('video', { direction: 'recvonly' });
          pc.ontrack = (event) => {
            if (videoRef.current && event.streams[0]) {
              videoRef.current.srcObject = event.streams[0];
              videoRef.current.play().catch(() => {});
              setMode('webrtc');
              onStatusChange?.('playing');
            }
          };

          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          const resp = await fetch(urls.webrtc_url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/sdp' },
            body: offer.sdp,
          });
          if (!resp.ok) throw new Error('WHEP unavailable');
          const answerSdp = await resp.text();
          await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
          await new Promise<void>((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('No WebRTC frame')),4000);
            const ready=()=>{clearTimeout(timer);resolve()};
            if(video.readyState>=2)ready();else video.addEventListener('loadeddata',ready,{once:true});
          });
          return;
        } catch {
          pc?.close();
          pc = null;
          if(!disposed)video.srcObject=null;
        }

        if (disposed) return;

        // Fallback to HLS.js
        const videoEl = videoRef.current;
        if (videoEl && Hls.isSupported()) {
          hls = new Hls({
            lowLatencyMode: true,
            backBufferLength: 10,
            maxBufferLength: 6,
          });
          hls.loadSource(urls.hls_url);
          hls.attachMedia(videoEl);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            videoEl.play().catch(() => {});
            setMode('hls');
            onStatusChange?.('playing');
          });
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) {
              setMode('fallback');
              onStatusChange?.('error');
            }
          });
        } else if (videoEl && videoEl.canPlayType('application/vnd.apple.mpegurl')) {
          videoEl.src = urls.hls_url;
          videoEl.play().catch(() => {});
          setMode('hls');
          onStatusChange?.('playing');
        } else {
          setMode('fallback');
          onStatusChange?.('error');
        }
      } catch {
        if (!disposed) {
          setMode('fallback');
          onStatusChange?.('error');
        }
      }
    };

    startStream();

    return () => {
      disposed = true;
      clearInterval(watchdog);
      video.srcObject=null;video.removeAttribute('src');video.load();
      if (pc) {
        pc.close();
        pc = null;
      }
      if (hls) {
        hls.destroy();
        hls = null;
      }
    };
  }, [camera.id, camera.is_demo, profile, onStatusChange, retry]);

  if (camera.is_demo) {
    return (
      <DemoSceneCanvas
        scene={camera.scene}
        cameraName={camera.camera_name}
        seed={Math.abs(camera.id)}
      />
    );
  }

  return (
    <div className="relative w-full h-full bg-[#05080C]">
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={`w-full h-full ${objectFitClass}`}
      />
      {mode === 'fallback' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#05080C]/90 text-center px-4">
          <div className="text-xs font-medium text-[#94A3B8]">
            Video unavailable · Check gateway and stream profile <button onClick={()=>setRetry(n=>n+1)} className="text-blue-400 ml-2">Retry</button>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-1">
            {camera.ip_address}:{camera.rtsp_port || 554}
          </div>
        </div>
      )}
    </div>
  );
};
