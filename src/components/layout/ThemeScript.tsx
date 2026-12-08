/**
 * Sets the theme before first paint. No stored choice means "follow the device", including when
 * the device switches between light and dark while the page is open.
 */
export function ThemeScript() {
  const script = `
    (() => {
      const root = document.documentElement;
      const query = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
      const stored = () => {
        try {
          const value = localStorage.getItem('nsLearner.theme');
          return value === 'dark' || value === 'light' ? value : null;
        } catch {
          return null;
        }
      };
      const apply = () => {
        const theme = stored() || (query && query.matches ? 'dark' : 'light');
        root.dataset.theme = theme;
        root.style.colorScheme = theme;
      };
      apply();
      if (query && query.addEventListener) query.addEventListener('change', apply);
    })();
  `;

  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
