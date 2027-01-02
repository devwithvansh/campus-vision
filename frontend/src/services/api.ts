import type {
  Camera,
  CameraGroup,
  CameraTestResult,
  SavedView,
  StreamUrls,
} from '../types';

const BASE = '';

export function getWorkstationId(): string {
  try {
    let id = localStorage.getItem('cv_workstation_id');
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `ws-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('cv_workstation_id', id);
    }
    return id;
  } catch {
    return 'default';
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Workstation-Id': getWorkstationId(),
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore parse errors
    }
    throw new Error(detail);
  }
  return res.json();
}

export const api = {
  // Health & System
  health: () => request<{ status: string; version: string }>('/api/health'),
  systemStatus: () => request<Record<string, any>>('/api/system/status'),
  streamingStatus: () => request<Record<string, any>>('/api/system/streaming-status'),
  getSettings: () => request<Record<string, string>>('/api/settings'),
  updateSettings: (settings: Record<string, any>) =>
    request<Record<string, string>>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),
  exportConfig: () => request<Record<string, any>>('/api/system/export-config'),

  // Demo cameras (isolated from production DB)
  getDemoCameras: (count = 24) =>
    request<{ is_demo: boolean; count: number; cameras: Camera[] }>(`/api/demo/cameras?count=${count}`),

  // Cameras
  listCameras: (params?: { search?: string; group_id?: number; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.group_id != null) qs.set('group_id', String(params.group_id));
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    const q = qs.toString();
    return request<Camera[]>(`/api/cameras${q ? `?${q}` : ''}`);
  },
  getCamera: (id: number) => request<Camera>(`/api/cameras/${id}`),
  createCamera: (payload: Record<string, any>) =>
    request<Camera>('/api/cameras', { method: 'POST', body: JSON.stringify(payload) }),
  updateCamera: (id: number, payload: Record<string, any>) =>
    request<Camera>(`/api/cameras/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCamera: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/cameras/${id}`, { method: 'DELETE' }),
  testCameraConfig: (payload: Record<string, any>) =>
    request<CameraTestResult>('/api/cameras/test', { method: 'POST', body: JSON.stringify(payload) }),
  testExistingCamera: (id: number) =>
    request<CameraTestResult>(`/api/cameras/${id}/test`, { method: 'POST' }),
  reconnectCamera: (id: number) =>
    request<Record<string, any>>(`/api/cameras/${id}/reconnect`, { method: 'POST' }),
  enableCamera: (id: number) =>
    request<Camera>(`/api/cameras/${id}/enable`, { method: 'POST' }),
  disableCamera: (id: number) =>
    request<Camera>(`/api/cameras/${id}/disable`, { method: 'POST' }),
  getStreamUrls: (id: number, profile: 'main' | 'sub' = 'main') =>
    request<StreamUrls>(`/api/cameras/${id}/stream?profile=${profile}`),
  bulkImport: (cameras: Array<Record<string, any>>, skipDuplicates = true) =>
    request<{ imported: number; skipped: number; errors: Array<{ ip_address: string; error: string }> }>(
      '/api/cameras/import',
      { method: 'POST', body: JSON.stringify({ cameras, skip_duplicates: skipDuplicates }) }
    ),
  getPresets: () => request<{ presets: Record<string, any> }>('/api/cameras/presets'),

  // Groups
  listGroups: () => request<CameraGroup[]>('/api/groups'),
  createGroup: (payload: { group_name: string; description?: string; sort_order?: number }) =>
    request<CameraGroup>('/api/groups', { method: 'POST', body: JSON.stringify(payload) }),
  updateGroup: (id: number, payload: Partial<CameraGroup>) =>
    request<CameraGroup>(`/api/groups/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteGroup: (id: number) =>
    request<{ deleted: boolean }>(`/api/groups/${id}`, { method: 'DELETE' }),

  // Saved Views
  listViews: () => request<SavedView[]>('/api/views'),
  createView: (payload: Record<string, any>) =>
    request<SavedView>('/api/views', { method: 'POST', body: JSON.stringify(payload) }),
  updateView: (id: number, payload: Record<string, any>) =>
    request<SavedView>(`/api/views/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteView: (id: number) =>
    request<{ deleted: boolean }>(`/api/views/${id}`, { method: 'DELETE' }),
  setDefaultView: (id: number) =>
    request<SavedView>(`/api/views/${id}/default`, { method: 'POST' }),

  // Slideshows
  listSlideshows: () => request<Array<Record<string, any>>>('/api/slideshows'),
  createSlideshow: (payload: Record<string, any>) =>
    request<Record<string, any>>('/api/slideshows', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSlideshow: (id: number) =>
    request<{ deleted: boolean }>(`/api/slideshows/${id}`, { method: 'DELETE' }),

  // Auth & LAN Network
  authStatus: () =>
    request<{
      require_login: boolean;
      setup_needed: boolean;
      authenticated: boolean;
      user: { username: string; role: string } | null;
      mode: string;
    }>('/api/auth/status'),
  authSetup: (username: string, password: string) =>
    request<{ username: string; role: string; token: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ username, password, role: 'super_admin' }),
    }),
  authLogin: (username: string, password: string) =>
    request<{ username: string; role: string; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  authLogout: () => request<{ logged_out: boolean }>('/api/auth/logout', { method: 'POST' }),
  getNetworkConfig: () => request<Record<string, any>>('/api/network/config'),
  listNetworkAdapters: () => request<{ adapters: Array<Record<string, any>> }>('/api/network/adapters'),
  updateNetworkConfig: (payload: Record<string, any>) =>
    request<Record<string, any>>('/api/network/config', { method: 'PUT', body: JSON.stringify(payload) }),
  testNetworkConfig: () => request<Record<string, any>>('/api/network/test', { method: 'POST' }),
  refreshNetworkConfig: () => request<Record<string, any>>('/api/network/refresh', { method: 'POST' }),
  rollbackNetworkConfig: () => request<Record<string, any>>('/api/network/rollback', { method: 'POST' }),
  downloadDiagnostics: () => request<Record<string, any>>('/api/network/diagnostics'),
  restartServer: () => request<Record<string, any>>('/api/network/restart', { method: 'POST' }),

  // Independent thin-client / workstation preferences (all authenticated roles)
  getPreferences: () =>
    request<{ user_key: string; workstation_id: string; preferences: Record<string, any> }>(
      '/api/preferences'
    ),
  savePreferences: (preferences: Record<string, any>) =>
    request<{ user_key: string; workstation_id: string; preferences: Record<string, any> }>(
      '/api/preferences',
      { method: 'PUT', body: JSON.stringify({ preferences }) }
    ),
};
