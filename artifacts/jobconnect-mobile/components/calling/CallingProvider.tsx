import React, { useEffect } from 'react';
import { CallingContext } from './CallingContext';
import { registerCallingLifecycle } from '@/lib/callingLifecycle';

export function CallingProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => registerCallingLifecycle(() => ''), []);
  return <CallingContext.Provider value={{
    supported: false, connected: false, busy: false, members: [], error: '', call: null, muted: false, cameraOff: false,
    connect: async () => {}, disconnect: () => {}, start: async () => {}, answer: async () => {}, end: () => {},
    toggleMute: () => {}, toggleCamera: () => {},
  }}>{children}</CallingContext.Provider>;
}
