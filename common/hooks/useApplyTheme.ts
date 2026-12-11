import { useEffect } from 'react';
import { followSystemTheme, useThemeStore } from '../state/themeStore';

/**
 * Applies the theme to <html> as the shadcn `dark` class, and colorblind mode as
 * `data-colorblind`, and keeps the theme following the system setting while no choice is saved.
 * Call once, high in the tree. An embed's `?theme=` is resolved in the store (see resolveTheme), so
 * charts and maps drawing from the store match the page.
 */
export const useApplyTheme = (): void => {
  const theme = useThemeStore((state) => state.theme);
  const colorblind = useThemeStore((state) => state.colorblind);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-colorblind', colorblind);
  }, [colorblind]);
  useEffect(followSystemTheme, []);
};
