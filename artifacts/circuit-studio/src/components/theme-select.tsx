import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

export default function ThemeSelect() {
  const { resolvedTheme, setTheme, theme } = useTheme();
  const selectedTheme = theme ?? 'system';
  const effectiveTheme = resolvedTheme ?? (selectedTheme === 'dark' ? 'dark' : 'light');
  const Icon = effectiveTheme === 'dark' ? Moon : Sun;
  const themeName = selectedTheme === 'system'
    ? `Following system appearance (${effectiveTheme})`
    : `${selectedTheme[0].toUpperCase()}${selectedTheme.slice(1)} appearance`;

  return (
    <div className="appearance-control">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="appearance-control__trigger"
            aria-label="Change color theme"
            title={`Color theme: ${themeName}`}
            data-testid="button-color-theme"
          >
            <Icon aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="bottom"
          sideOffset={8}
          className="appearance-control__menu"
          data-testid="menu-color-theme"
        >
          <DropdownMenuLabel className="appearance-control__menu-label">
            Appearance
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={selectedTheme} onValueChange={setTheme}>
            <DropdownMenuRadioItem
              value="system"
              className="appearance-control__option"
              data-testid="option-color-theme-system"
            >
              Follow system
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem
              value="light"
              className="appearance-control__option"
              data-testid="option-color-theme-light"
            >
              Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem
              value="dark"
              className="appearance-control__option"
              data-testid="option-color-theme-dark"
            >
              Dark
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
