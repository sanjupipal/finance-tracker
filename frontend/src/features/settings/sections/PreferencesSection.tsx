import { useState, type ReactNode } from 'react';
import { Button, ErrorState, LoadingState } from '../../../components/common/ui';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';
import { useAuthorization } from '../../../security/useAuthorization';
import { useUserPreferences } from '../../../context/UserPreferencesContext';
import type { PreferencesPatch } from '../../../services/api/me';
import { currentIndianFY, formatINR } from '../../../utils/format';
import {
  CHART_OPTIONS,
  COUNTRY_OPTIONS,
  CURRENCY_OPTIONS,
  CURRENCY_STYLE_OPTIONS,
  DASHBOARD_PERIOD_OPTIONS,
  DATE_FORMAT_OPTIONS,
  DENSITY_OPTIONS,
  diffPreferences,
  FIRST_DAY_OPTIONS,
  FY_MONTH_OPTIONS,
  LANDING_OPTIONS,
  LANGUAGE_OPTIONS,
  PRECISION_OPTIONS,
  REPORTING_DAY_MAX,
  REPORTING_DAY_MIN,
  TABLE_DENSITY_OPTIONS,
  THEME_OPTIONS,
  TIME_FORMAT_OPTIONS,
  TIMEZONE_OPTIONS,
  TX_RANGE_OPTIONS,
  validatePreferences,
  withCurrent,
  type Option,
} from '../preferencesModel';

interface Props {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type TextKey = 'language' | 'country' | 'timezone' | 'dateFormat' | 'timeFormat' | 'firstDayOfWeek' | 'defaultCurrency'
  | 'currencyDisplayStyle' | 'defaultTxDateRange' | 'defaultDashboardPeriod' | 'theme' | 'layoutDensity'
  | 'defaultLandingPage' | 'chartStyle' | 'tableDensity';
type NumberKey = 'decimalPrecision' | 'financialYearStartMonth';
type FlagKey = 'indianNumberGrouping' | 'sidebarCollapsed' | 'reducedMotion' | 'highContrast';

export function PreferencesSection({ onNotify }: Props) {
  const { preferences, loading, updatePreferences, resetPreferences, refreshPreferences } = useUserPreferences();
  const { can } = useAuthorization();
  const canUpdate = can('preferences.update.self');
  const [edits, setEdits] = useState<PreferencesPatch>({});
  // Raw text of the reporting-day box so a half-typed value does not snap back while editing.
  const [dayText, setDayText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!preferences) {
    return loading
      ? <LoadingState label="Loading preferences..." />
      : <ErrorState message="Unable to load your preferences." onRetry={() => void refreshPreferences()} />;
  }

  const draft = { ...preferences, ...edits };
  const changes = diffPreferences(preferences, edits);
  const dirty = Object.keys(changes).length > 0;
  const errors = validatePreferences(draft);
  const invalid = Object.keys(errors).length > 0;
  const disabled = !canUpdate || saving;

  const edit = (patch: PreferencesPatch) => setEdits((current) => ({ ...current, ...patch }));
  const discard = () => {
    setEdits({});
    setDayText(null);
  };

  const text = (key: TextKey, label: string, options: readonly Option[]): ReactNode => (
    <FormField label={label} error={errors[key]}>
      <Select aria-label={label} value={draft[key]} disabled={disabled} onChange={(e) => edit({ [key]: e.target.value })}>
        {withCurrent(options, draft[key]).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    </FormField>
  );
  const numeric = (key: NumberKey, label: string, options: readonly Option[]): ReactNode => (
    <FormField label={label} error={errors[key]}>
      <Select aria-label={label} value={String(draft[key])} disabled={disabled} onChange={(e) => edit({ [key]: Number(e.target.value) })}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    </FormField>
  );
  const flag = (key: FlagKey, label: string): ReactNode => (
    <label className="chip-check">
      <input type="checkbox" checked={draft[key]} disabled={disabled} onChange={(e) => edit({ [key]: e.target.checked })} />
      <span>{label}</span>
    </label>
  );

  const save = async () => {
    if (!dirty || invalid) return;
    setSaving(true);
    try {
      await updatePreferences(changes);
      discard();
      onNotify('Preferences saved and applied.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Unable to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setConfirmReset(false);
    setSaving(true);
    try {
      await resetPreferences();
      discard();
      onNotify('Preferences reset to defaults.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Unable to reset preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="stack-md"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <SectionCard
        title="Appearance and accessibility"
        subtitle="Saved to your account and applied immediately to the whole interface"
      >
        <div className="form-grid">
          {text('theme', 'Theme', THEME_OPTIONS)}
          {text('layoutDensity', 'Layout density', DENSITY_OPTIONS)}
          {text('tableDensity', 'Table density', TABLE_DENSITY_OPTIONS)}
          {text('defaultLandingPage', 'Default landing page', LANDING_OPTIONS)}
          {text('chartStyle', 'Preferred chart style', CHART_OPTIONS)}
        </div>
        <div className="inline-actions settings-actions">
          {flag('reducedMotion', 'Reduced motion (disable transitions)')}
          {flag('highContrast', 'High contrast borders & labels')}
          {flag('sidebarCollapsed', 'Compact sidebar labels')}
        </div>
      </SectionCard>

      <SectionCard
        title="Regional and financial formats"
        subtitle={`Active financial year: ${currentIndianFY(new Date(), draft.financialYearStartMonth)} · Preview amount: ${formatINR(125430.5)}`}
      >
        <div className="form-grid">
          {text('language', 'Language', LANGUAGE_OPTIONS)}
          {text('country', 'Country', COUNTRY_OPTIONS)}
          <FormField label="State / Region" error={errors.state}>
            <Input
              aria-label="State / Region"
              value={draft.state ?? ''}
              disabled={disabled}
              placeholder="Maharashtra / Karnataka"
              onChange={(e) => edit({ state: e.target.value })}
            />
          </FormField>
          {text('timezone', 'Timezone', TIMEZONE_OPTIONS)}
          {text('dateFormat', 'Date format', DATE_FORMAT_OPTIONS)}
          {text('timeFormat', 'Time format', TIME_FORMAT_OPTIONS)}
          {text('firstDayOfWeek', 'First day of week', FIRST_DAY_OPTIONS)}
          {text('defaultCurrency', 'Default currency', CURRENCY_OPTIONS)}
          {text('currencyDisplayStyle', 'Currency display', CURRENCY_STYLE_OPTIONS)}
          {numeric('decimalPrecision', 'Decimal precision', PRECISION_OPTIONS)}
          {numeric('financialYearStartMonth', 'FY start month', FY_MONTH_OPTIONS)}
          <FormField label="Reporting start day" error={errors.monthlyReportingStartDay}>
            <Input
              aria-label="Reporting start day"
              type="number"
              inputMode="numeric"
              min={REPORTING_DAY_MIN}
              max={REPORTING_DAY_MAX}
              value={dayText ?? String(draft.monthlyReportingStartDay)}
              disabled={disabled}
              onChange={(e) => {
                setDayText(e.target.value);
                edit({ monthlyReportingStartDay: e.target.value === '' ? Number.NaN : Number(e.target.value) });
              }}
            />
          </FormField>
          {text('defaultTxDateRange', 'Default transaction range', TX_RANGE_OPTIONS)}
          {text('defaultDashboardPeriod', 'Default dashboard period', DASHBOARD_PERIOD_OPTIONS)}
        </div>
        <div className="inline-actions settings-actions">
          {flag('indianNumberGrouping', 'Use Indian number grouping (lakhs/crores, e.g. 1,25,000)')}
        </div>
      </SectionCard>

      <PermissionGuard permission="preferences.update.self">
        <div className="inline-actions">
          <Button type="submit" disabled={!dirty || invalid || saving}>
            {saving ? 'Saving...' : 'Save preferences'}
          </Button>
          {dirty ? <Button variant="ghost" onClick={discard} disabled={saving}>Cancel</Button> : null}
          <Button variant="ghost" onClick={() => setConfirmReset(true)} disabled={saving}>Reset to defaults</Button>
        </div>
      </PermissionGuard>

      {confirmReset ? (
        <ConfirmDialog
          title="Reset all preferences to defaults?"
          description="Your theme, formats and display settings return to their defaults. This only affects your own account."
          confirmLabel="Reset preferences"
          onConfirm={() => void reset()}
          onCancel={() => setConfirmReset(false)}
        />
      ) : null}
    </form>
  );
}
