import { useEffect, useState } from 'react';
import { Button } from '../../../components/common/ui';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { useUserPreferences } from '../../../context/UserPreferencesContext';
import type { UserPreferences } from '../../../services/api/settingsCenter';
import { currentIndianFY, formatINR } from '../../../utils/format';

interface Props {
  mode: 'profile' | 'appearance';
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function ProfilePreferencesSection({ mode, onNotify }: Props) {
  const { preferences, updatePreferences, resetPreferences } = useUserPreferences();
  const [draft, setDraft] = useState<UserPreferences | null>(preferences);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (preferences) setDraft(preferences);
  }, [preferences]);

  if (!draft) {
    return (
      <SectionCard title={mode === 'profile' ? 'Profile & Preferences' : 'Appearance & Accessibility'}>
        <p className="muted">Loading preferences...</p>
      </SectionCard>
    );
  }

  const dirty = preferences ? JSON.stringify(draft) !== JSON.stringify(preferences) : false;

  const handleSave = async () => {
    setSaving(true);
    try {
      await updatePreferences(draft);
      onNotify(mode === 'profile' ? 'Profile & regional preferences saved.' : 'Appearance & accessibility settings applied.');
    } catch (e) {
      onNotify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const next = await resetPreferences();
      setDraft(next);
      onNotify('Preferences reset to defaults.');
    } catch (e) {
      onNotify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'appearance') {
    return (
      <SectionCard
        title="Appearance & Accessibility"
        subtitle="Persisted across sessions and applied immediately to the entire interface"
      >
        <div className="form-grid">
          <FormField label="Theme">
            <Select
              aria-label="Theme"
              value={draft.theme}
              onChange={(e) => setDraft({ ...draft, theme: e.target.value })}
            >
              <option value="system">System default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
          </FormField>
          <FormField label="Layout Density">
            <Select
              aria-label="Layout Density"
              value={draft.layoutDensity}
              onChange={(e) => setDraft({ ...draft, layoutDensity: e.target.value })}
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </Select>
          </FormField>
          <FormField label="Default Landing Route">
            <Select
              aria-label="Default Landing Route"
              value={draft.defaultLandingPage}
              onChange={(e) => setDraft({ ...draft, defaultLandingPage: e.target.value })}
            >
              <option value="/">Dashboard</option>
              <option value="/ledger">Transactions</option>
              <option value="/wealth">Wealth</option>
              <option value="/budgets">Budgets</option>
              <option value="/settings">Settings</option>
            </Select>
          </FormField>
          <FormField label="Preferred Chart Style">
            <Select
              aria-label="Preferred Chart Style"
              value={draft.chartStyle}
              onChange={(e) => setDraft({ ...draft, chartStyle: e.target.value })}
            >
              <option value="BAR">Bar Chart</option>
              <option value="LINE">Line Chart</option>
              <option value="AREA">Area Chart</option>
            </Select>
          </FormField>
        </div>

        <div className="inline-actions" style={{ marginTop: 14 }}>
          <label className="chip-check">
            <input
              type="checkbox"
              checked={draft.reducedMotion}
              onChange={(e) => setDraft({ ...draft, reducedMotion: e.target.checked })}
            />
            <span>Reduced motion (disable transitions)</span>
          </label>
          <label className="chip-check">
            <input
              type="checkbox"
              checked={draft.highContrast}
              onChange={(e) => setDraft({ ...draft, highContrast: e.target.checked })}
            />
            <span>High contrast borders & labels</span>
          </label>
          <label className="chip-check">
            <input
              type="checkbox"
              checked={draft.sidebarCollapsed}
              onChange={(e) => setDraft({ ...draft, sidebarCollapsed: e.target.checked })}
            />
            <span>Compact sidebar labels</span>
          </label>
        </div>

        <div className="inline-actions" style={{ marginTop: 18 }}>
          <Button onClick={handleSave} disabled={saving || !dirty}>
            {saving ? 'Saving...' : 'Save Appearance'}
          </Button>
          {dirty ? (
            <Button variant="ghost" onClick={() => setDraft(preferences)}>Cancel</Button>
          ) : null}
          <Button variant="ghost" onClick={handleReset} disabled={saving}>Reset Defaults</Button>
        </div>
      </SectionCard>
    );
  }

  return (
    <div className="stack-md">
      <SectionCard
        title="Profile & Regional Financial Preferences"
        subtitle={`Active Financial Year: ${currentIndianFY(new Date(), draft.financialYearStartMonth)} · Preview amount: ${formatINR(125430.5)}`}
      >
        <div className="form-grid">
          <FormField label="Display Name">
            <Input
              aria-label="Display Name"
              value={draft.displayName}
              onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
            />
          </FormField>
          <FormField label="Email Address">
            <Input
              aria-label="Email Address"
              type="email"
              value={draft.email || ''}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              placeholder="owner@household.local"
            />
          </FormField>
          <FormField label="Country">
            <Select
              aria-label="Country"
              value={draft.country}
              onChange={(e) => setDraft({ ...draft, country: e.target.value })}
            >
              <option value="IN">India (IN)</option>
              <option value="US">United States (US)</option>
              <option value="GB">United Kingdom (GB)</option>
              <option value="SG">Singapore (SG)</option>
            </Select>
          </FormField>
          <FormField label="State / Region">
            <Input
              aria-label="State / Region"
              value={draft.state || ''}
              onChange={(e) => setDraft({ ...draft, state: e.target.value })}
              placeholder="Maharashtra / Karnataka"
            />
          </FormField>
          <FormField label="Timezone">
            <Select
              aria-label="Timezone"
              value={draft.timezone}
              onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
            </Select>
          </FormField>
          <FormField label="Date Format">
            <Select
              aria-label="Date Format"
              value={draft.dateFormat}
              onChange={(e) => setDraft({ ...draft, dateFormat: e.target.value })}
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY (Indian)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY (US)</option>
            </Select>
          </FormField>
          <FormField label="Default Currency">
            <Select
              aria-label="Default Currency"
              value={draft.defaultCurrency}
              onChange={(e) => setDraft({ ...draft, defaultCurrency: e.target.value })}
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </Select>
          </FormField>
          <FormField label="Currency Display">
            <Select
              aria-label="Currency Display"
              value={draft.currencyDisplayStyle}
              onChange={(e) => setDraft({ ...draft, currencyDisplayStyle: e.target.value })}
            >
              <option value="SYMBOL">Symbol (₹1,25,000)</option>
              <option value="CODE">ISO Code (INR 1,25,000)</option>
            </Select>
          </FormField>
          <FormField label="Decimal Precision">
            <Select
              aria-label="Decimal Precision"
              value={String(draft.decimalPrecision)}
              onChange={(e) => setDraft({ ...draft, decimalPrecision: Number(e.target.value) })}
            >
              <option value="0">0 decimals</option>
              <option value="2">2 decimals</option>
              <option value="3">3 decimals</option>
            </Select>
          </FormField>
          <FormField label="FY Start Month">
            <Select
              aria-label="FY Start Month"
              value={String(draft.financialYearStartMonth)}
              onChange={(e) => setDraft({ ...draft, financialYearStartMonth: Number(e.target.value) })}
            >
              <option value="4">April (Indian FY)</option>
              <option value="1">January (Calendar Year)</option>
              <option value="7">July</option>
            </Select>
          </FormField>
          <FormField label="Reporting Start Day">
            <Input
              aria-label="Reporting Start Day"
              type="number"
              min={1}
              max={28}
              value={draft.monthlyReportingStartDay}
              onChange={(e) => setDraft({ ...draft, monthlyReportingStartDay: Number(e.target.value) || 1 })}
            />
          </FormField>
          <FormField label="Default Tx Range">
            <Select
              aria-label="Default Tx Range"
              value={draft.defaultTxDateRange}
              onChange={(e) => setDraft({ ...draft, defaultTxDateRange: e.target.value })}
            >
              <option value="30D">Last 30 days</option>
              <option value="MONTH">Current Month</option>
              <option value="90D">Last 90 days</option>
              <option value="FY">Current Financial Year</option>
            </Select>
          </FormField>
        </div>

        <div className="inline-actions" style={{ marginTop: 12 }}>
          <label className="chip-check">
            <input
              type="checkbox"
              checked={draft.indianNumberGrouping}
              onChange={(e) => setDraft({ ...draft, indianNumberGrouping: e.target.checked })}
            />
            <span>Use Indian number grouping (lakhs/crores, e.g. 1,25,000)</span>
          </label>
        </div>

        <div className="inline-actions" style={{ marginTop: 18 }}>
          <Button onClick={handleSave} disabled={saving || !dirty}>
            {saving ? 'Saving...' : 'Save Preferences'}
          </Button>
          {dirty ? (
            <Button variant="ghost" onClick={() => setDraft(preferences)}>Discard Changes</Button>
          ) : null}
          <Button variant="ghost" onClick={handleReset} disabled={saving}>Reset Defaults</Button>
        </div>
      </SectionCard>
    </div>
  );
}
