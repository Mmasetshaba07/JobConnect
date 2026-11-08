import { createContext, useContext } from 'react';
import type { CallingMember } from '@/lib/callingApi';

export type CallMode = 'voice' | 'video';
export type CallView = {
  id: string; mode: CallMode; peer: CallingMember;
  phase: 'incoming' | 'preparing' | 'ringing' | 'connecting' | 'connected' | 'reconnecting';
};
export type CallingContextValue = {
  supported: boolean; connected: boolean; busy: boolean; members: CallingMember[];
  error: string; call: CallView | null; muted: boolean; cameraOff: boolean;
  connect: (password?: string) => Promise<void>; disconnect: () => void;
  start: (member: CallingMember, mode: CallMode) => Promise<void>;
  answer: () => Promise<void>; end: (decline?: boolean) => void;
  toggleMute: () => void; toggleCamera: () => void;
};
export const CallingContext = createContext<CallingContextValue | null>(null);
export function useCalling() {
  const context = useContext(CallingContext);
  if (!context) throw new Error('CallingProvider is missing');
  return context;
}
