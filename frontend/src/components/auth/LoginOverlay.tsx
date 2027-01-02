import React, { useState } from 'react';
import { Lock, User, AlertCircle, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { api } from '../../services/api';

interface Props {
  setupNeeded: boolean;
  onAuthenticated: (user: { username: string; role: string }) => void;
}

export const LoginOverlay: React.FC<Props> = ({ setupNeeded, onAuthenticated }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Enter both username and password.');
      return;
    }
    if (setupNeeded && password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (setupNeeded && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = setupNeeded
        ? await api.authSetup(username.trim(), password)
        : await api.authLogin(username.trim(), password);
      onAuthenticated({ username: res.username, role: res.role });
    } catch (err: any) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-scene fixed inset-0 z-[100] bg-cv-bg flex items-center justify-center p-4">
      <div className="w-full max-w-[400px] bg-cv-surface border border-cv-border rounded-[16px] shadow-2xl p-7">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size={38} />
          <h1 className="text-[20px] font-bold tracking-[0.04em] text-cv-text mt-3">
            CHAKRA SRE CAMPUS VIEW
          </h1>
          <p className="text-[12px] text-cv-text-secondary mt-1">
            {setupNeeded
              ? 'First-time setup — create the Super Admin account.'
              : 'Sign in to access centralized live camera monitoring.'}
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#ff736b]/10 border border-[#ff736b]/30 text-[12px] text-[#FCA5A5]">
            <AlertCircle className="w-4 h-4 shrink-0 text-cv-offline" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-cv-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full bg-cv-bg border border-cv-border rounded-lg pl-9 pr-3 py-2.5 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-cv-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-cv-bg border border-cv-border rounded-lg pl-9 pr-3 py-2.5 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
              />
            </div>
          </div>

          {setupNeeded && (
            <div>
              <label className="block text-[12px] font-medium text-[#e9dad4] mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-cv-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-cv-bg border border-cv-border rounded-lg pl-9 pr-3 py-2.5 text-[13px] text-cv-text focus:outline-none focus:border-cv-accent"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium py-2.5 rounded-lg transition-colors disabled:opacity-60"
          >
            {busy ? 'Please wait...' : setupNeeded ? 'Create Super Admin Account' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};
