export type CameraStatus =
  | 'online'
  | 'offline'
  | 'connecting'
  | 'reconnecting'
  | 'auth_error'
  | 'disabled'
  | 'stream_error'
  | 'stalled';

export interface Camera {
  id: number;
  camera_name: string;
  ip_address: string;
  hostname?: string;
  manufacturer: string;
  model?: string;
  group_id?: number | null;
  group_name?: string | null;
  location?: string;
  protocol?: string;
  rtsp_port?: number;
  onvif_port?: number;
  http_port?: number;
  channel?: number;
  has_credentials?: boolean;
  username_hint?: string;
  main_stream_path?: string;
  sub_stream_path?: string;
  has_custom_stream_url?: boolean;
  preferred_profile?: 'auto' | 'main' | 'sub' | string;
  transport?: 'TCP' | 'UDP' | string;
  connection_timeout?: number;
  auto_reconnect?: boolean;
  enabled: boolean;
  resolution: string;
  codec: string;
  fps?: number | null;
  notes?: string;
  status: CameraStatus;
  status_message?: string;
  retry_in_seconds?: number | null;
  last_connected_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  is_demo?: boolean;
  scene?: string;
}

export interface CameraGroup {
  id: number;
  group_name: string;
  description: string;
  sort_order: number;
  camera_count: number;
}

export interface TestStage {
  key: string;
  label: string;
  status: 'pending' | 'running' | 'ok' | 'error' | 'skipped';
  detail: string;
}

export interface CameraTestResult {
  success: boolean;
  status: string;
  error_code: string;
  message: string;
  detected_manufacturer: string;
  detected_model: string;
  detected_resolution: string;
  detected_codec: string;
  detected_fps?: number | null;
  main_stream_path: string;
  sub_stream_path: string;
  profiles: Array<{ token: string; name: string; uri_path: string }>;
  preview_url?: string | null;
  stages: TestStage[];
}

export interface LayoutTileGeometry {
  id: string;
  row: number; // 0-indexed
  col: number; // 0-indexed
  rowSpan: number;
  colSpan: number;
  cameraId?: number | null;
  pinned?: boolean;
}

export interface CustomLayoutConfig {
  name: string;
  rows: number;
  cols: number;
  gap: number;
  snapToGrid: boolean;
  tiles: LayoutTileGeometry[];
}

export interface SavedViewCameraItem {
  camera_id: number;
  tile_position: number;
  tile_geometry: Record<string, any>;
  is_pinned: boolean;
  stream_profile: string;
  sort_order: number;
}

export interface SavedView {
  id: number;
  view_name: string;
  layout_type: 'preset' | 'focus' | 'custom' | 'smart' | string;
  layout_configuration: Record<string, any>;
  display_preferences: Record<string, any>;
  is_default: boolean;
  keyboard_shortcut: string;
  cameras: SavedViewCameraItem[];
  created_at?: string;
  updated_at?: string;
}

export type SlideshowMode =
  | 'single'
  | 'batch'
  | 'sliding'
  | 'pinned'
  | 'primary'
  | 'random'
  | 'group'
  | 'saved_view'
  | 'playlist';

export interface SlideshowConfig {
  playlist?: {id:number,seconds:number}[];
  enabled: boolean;
  paused: boolean;
  source: 'all' | 'selected' | 'group' | 'saved_view';
  sourceGroupId?: number | null;
  sourceViewId?: number | null;
  camerasPerScreen: number;
  mode: SlideshowMode;
  intervalSeconds: number;
  slideStep: number;
  transition: 'instant' | 'fade' | 'crossfade';
  pinnedCameraIds: number[];
  skipOffline: boolean;
  pauseOnInteraction: boolean;
  loop: boolean;
  currentSlide: number;
  remainingSeconds: number;
}

export interface StreamUrls {
  camera_id: number;
  gateway_running: boolean;
  registered: boolean;
  path: string;
  webrtc_url: string;
  hls_url: string;
  rtsp_gateway_url: string;
  profile: 'main' | 'sub';
}

export type ActiveTab = 'live' | 'cameras' | 'views' | 'builder';
export type FitMode = 'fit' | 'fill' | 'original';
export type LayoutFitEngine = 'smart' | 'equal' | 'focus' | 'custom';
