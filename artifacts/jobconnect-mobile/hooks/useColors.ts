import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import colors from '@/constants/colors';

type Mode = 'light' | 'dark';
const ThemeContext = createContext<{ mode: Mode; setMode: (mode: Mode) => Promise<void> } | undefined>(undefined);
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [selected, setSelected] = useState<Mode>();
  const generation = useRef(0);
  useEffect(() => {
    const expected = generation.current;
    void AsyncStorage.getItem('jobconnect.theme').then(value => {
      if (generation.current === expected && (value === 'light' || value === 'dark')) setSelected(value);
    }).catch(error => console.error('Could not load appearance:', error));
  }, []);
  const setMode = async (mode: Mode) => {
    generation.current++;
    await AsyncStorage.setItem('jobconnect.theme', mode);
    setSelected(mode);
  };
  return createElement(ThemeContext.Provider, { value: { mode: selected ?? (system === 'dark' ? 'dark' : 'light'), setMode } }, children);
}
export function useAppTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('Appearance provider is missing.');
  return theme;
}
export function useColors() {
  const theme = useContext(ThemeContext);
  const system = useColorScheme();
  const mode = theme?.mode ?? (system === 'dark' ? 'dark' : 'light');
  return { ...colors[mode], radius: colors.radius };
}
