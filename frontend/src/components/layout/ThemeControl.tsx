import { useTheme, type ThemePreference } from '../../context/UserPreferencesContext';
import { SegmentedControl } from '../ui/SegmentedControl';

const THEMES: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

export function ThemeControl() {
  const { preference, setTheme } = useTheme();
  return (
    <div className="disc-section">
      <span className="disc-heading" aria-hidden="true">Theme</span>
      <SegmentedControl
        label="Theme"
        options={THEMES}
        value={preference}
        // A failed save leaves the current theme in place, which is the visible outcome.
        onChange={(next) => void setTheme(next).catch(() => undefined)}
      />
    </div>
  );
}
