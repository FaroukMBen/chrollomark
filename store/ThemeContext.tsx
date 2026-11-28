import React, { createContext, useContext, useMemo } from 'react';

type ThemeMode = 'dark';

interface ThemeContextType {
  theme: 'dark';
  themeMode: ThemeMode;
  setThemeMode: (mode: any) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark',
  themeMode: 'dark',
  setThemeMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const value = useMemo<ThemeContextType>(
    () => ({
      theme: 'dark',
      themeMode: 'dark',
      setThemeMode: () => {},
      toggleTheme: () => {},
    }),
    []
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
