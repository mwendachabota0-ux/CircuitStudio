import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

export default function ThemeSelect() {
  const { resolvedTheme, setTheme, theme } = useTheme();
  const selectedTheme = theme ?? 'system';
  const effectiveTheme = resolvedTheme ?? (selectedTheme === 'dark' ? 'dark' : 'light');
  const Icon = effectiveTheme === 'dark' ? Moon : Sun;

  return (
    <label className="appearance-control">
      <Icon aria-hidden="true" />
      <span className="appearance-control__label">Appearance</span>
      <select
        aria-label="Color theme"
        title={selectedTheme === 'system'
          ? `Following system appearance (${resolvedTheme ?? 'light'})`
          : `${selectedTheme[0].toUpperCase()}${selectedTheme.slice(1)} appearance`}
        data-testid="select-color-theme"
        value={selectedTheme}
        onChange={(event) => setTheme(event.target.value)}
      >
        <option value="system">Follow system</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
