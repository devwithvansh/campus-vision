import { useEffect } from 'react';
import { useAppStore } from '../stores/useAppStore';

export function useCameraStatusWS() {
  const setStatusOverride = useAppStore((s) => s.setStatusOverride);
  const setStatusOverridesBulk = useAppStore((s) => s.setStatusOverridesBulk);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/camera-status`;
      try {
        ws = new WebSocket(url);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'snapshot' && msg.statuses) {
              setStatusOverridesBulk(msg.statuses);
            } else if (msg.type === 'camera_status' && msg.camera_id) {
              setStatusOverride(msg.camera_id, {
                status: msg.status,
                status_message: msg.status_message,
                retry_in_seconds: msg.retry_in_seconds,
              });
            }
          } catch {
            // ignore malformed
          }
        };
        ws.onclose = () => {
          if (!disposed) {
            retryTimer = window.setTimeout(connect, 5000);
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        retryTimer = window.setTimeout(connect, 5000);
      }
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [setStatusOverride, setStatusOverridesBulk]);
}
