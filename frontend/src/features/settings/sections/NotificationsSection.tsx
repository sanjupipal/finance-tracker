import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  listNotificationPreferences,
  updateNotificationPreference,
  type NotificationPreferenceDto,
} from '../../../services/api/me';
import { Badge, EmptyState, ErrorState, LoadingState } from '../../../components/common/ui';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { Button } from '../../../components/ui/Button';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';
import { useAuthorization } from '../../../security/useAuthorization';
import {
  categoryTitle,
  diffAlert,
  FREQUENCY_OPTIONS,
  groupByCategory,
  toAlertDraft,
  validateAlertDraft,
  type AlertDraft,
} from '../notificationsModel';

export const NOTIFICATIONS_QUERY_KEY = ['me', 'notification-preferences'] as const;

type Notify = (msg: string, type?: 'success' | 'error') => void;

interface RowProps {
  alert: NotificationPreferenceDto;
  draft: AlertDraft;
  disabled: boolean;
  onChange: (next: Partial<AlertDraft>) => void;
}

/** One compact row: the switches are always visible, schedule and threshold open on demand. */
function AlertRow({ alert, draft, disabled, onChange }: RowProps) {
  const errors = validateAlertDraft(alert, draft);
  const invalid = Object.keys(errors).length > 0;
  const idPrefix = `alert-${alert.alertKey}`;
  const toggle = (key: 'enabled' | 'inAppEnabled' | 'emailEnabled', suffix: string, label: string) => (
    <label className="chip-check">
      <input
        type="checkbox"
        aria-label={`${alert.label} ${suffix}`}
        checked={draft[key]}
        disabled={disabled}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <li className="alert-row" data-alert-key={alert.alertKey}>
      <div className="alert-row-head">
        <div>
          <div className="strong">{alert.label}</div>
          {alert.description ? <div className="muted">{alert.description}</div> : null}
        </div>
        <div className="inline-actions">
          {toggle('enabled', 'active', 'Active')}
          {toggle('inAppEnabled', 'in-app', 'In-App')}
          {toggle('emailEnabled', 'email', 'Email')}
        </div>
      </div>

      <details className="alert-row-details" open={invalid || undefined}>
        <summary>
          Frequency, quiet hours{alert.thresholdValue !== null ? ' and threshold' : ''}
          <span className="sr-only"> for {alert.label}</span>
        </summary>
        <div className="form-grid">
          {alert.thresholdValue !== null ? (
            <FormField label="Threshold" error={errors.threshold}>
              <Input
                id={`${idPrefix}-threshold`}
                aria-label={`${alert.label} threshold`}
                type="number"
                min={0}
                step="any"
                value={draft.threshold}
                disabled={disabled}
                onChange={(e) => onChange({ threshold: e.target.value })}
              />
            </FormField>
          ) : null}
          <FormField label="Frequency">
            <Select
              id={`${idPrefix}-frequency`}
              aria-label={`${alert.label} frequency`}
              value={draft.frequency}
              disabled={disabled}
              onChange={(e) => onChange({ frequency: e.target.value })}
            >
              {FREQUENCY_OPTIONS.some((o) => o.value === draft.frequency)
                ? null
                : <option value={draft.frequency}>{draft.frequency}</option>}
              {FREQUENCY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </FormField>
          <FormField label="Quiet hours from" error={errors.quietHoursStart}>
            <Input
              id={`${idPrefix}-quiet-start`}
              aria-label={`${alert.label} quiet hours start`}
              type="time"
              value={draft.quietHoursStart}
              disabled={disabled}
              onChange={(e) => onChange({ quietHoursStart: e.target.value })}
            />
          </FormField>
          <FormField label="Quiet hours until" error={errors.quietHoursEnd}>
            <Input
              id={`${idPrefix}-quiet-end`}
              aria-label={`${alert.label} quiet hours end`}
              type="time"
              value={draft.quietHoursEnd}
              disabled={disabled}
              onChange={(e) => onChange({ quietHoursEnd: e.target.value })}
            />
          </FormField>
        </div>
      </details>
    </li>
  );
}

/** All alerts share one Save; only the alerts that changed are sent, one PATCH each. */
function AlertsForm({ alerts, onNotify }: { alerts: NotificationPreferenceDto[]; onNotify: Notify }) {
  const client = useQueryClient();
  const { can } = useAuthorization();
  const canUpdate = can('notifications.update.self');
  // Only edited alerts have an entry; the rest show the saved server values.
  const [edits, setEdits] = useState<Record<string, AlertDraft>>({});

  const draftOf = (alert: NotificationPreferenceDto) => edits[alert.alertKey] ?? toAlertDraft(alert);
  const changed = alerts
    .map((alert) => ({ alert, patch: diffAlert(alert, draftOf(alert)) }))
    .filter(({ patch }) => Object.keys(patch).length > 0);
  const invalid = alerts.some((alert) => Object.keys(validateAlertDraft(alert, draftOf(alert))).length > 0);

  const saveMut = useMutation({
    mutationFn: async (items: typeof changed) => {
      const results = await Promise.allSettled(
        items.map(({ alert, patch }) => updateNotificationPreference(alert.alertKey, patch)),
      );
      const saved: NotificationPreferenceDto[] = [];
      const failures: Error[] = [];
      for (const result of results) {
        if (result.status === 'fulfilled') saved.push(result.value);
        else failures.push(result.reason as Error);
      }
      return { saved, failures };
    },
    onSuccess: ({ saved, failures }, items) => {
      // Reflect exactly what the server stored; a failed alert keeps its draft.
      client.setQueryData<NotificationPreferenceDto[]>(NOTIFICATIONS_QUERY_KEY, (list) =>
        list?.map((item) => saved.find((s) => s.alertKey === item.alertKey) ?? item),
      );
      setEdits((current) => {
        const next = { ...current };
        for (const item of saved) delete next[item.alertKey];
        return next;
      });
      if (failures.length === 0) {
        onNotify(items.length === 1 ? `"${items[0].alert.label}" alert saved.` : `${items.length} alerts saved.`);
      } else {
        const partial = saved.length > 0 ? `${saved.length} saved, ${failures.length} not saved. ` : '';
        onNotify(`${partial}${failures[0].message}`, 'error');
      }
    },
  });

  const disabled = !canUpdate || saveMut.isPending;

  return (
    <form
      className="stack-md"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (changed.length > 0 && !invalid && !saveMut.isPending) saveMut.mutate(changed);
      }}
    >
      {groupByCategory(alerts).map(([category, group], index) => (
        <SectionCard
          key={category}
          title={categoryTitle(category)}
          subtitle={index === 0 ? 'Choose which alerts you receive, how often, and when to stay quiet.' : undefined}
          right={<Badge>{group.length}</Badge>}
        >
          <ul className="alert-list">
            {group.map((alert) => (
              <AlertRow
                key={alert.alertKey}
                alert={alert}
                draft={draftOf(alert)}
                disabled={disabled}
                onChange={(next) =>
                  setEdits((current) => ({
                    ...current,
                    [alert.alertKey]: { ...(current[alert.alertKey] ?? toAlertDraft(alert)), ...next },
                  }))
                }
              />
            ))}
          </ul>
        </SectionCard>
      ))}

      <PermissionGuard permission="notifications.update.self">
        <div className="settings-savebar">
          <Button type="submit" disabled={changed.length === 0 || invalid || saveMut.isPending}>
            {saveMut.isPending ? 'Saving...' : 'Save notifications'}
          </Button>
          {changed.length > 0 ? (
            <Button variant="ghost" onClick={() => setEdits({})} disabled={saveMut.isPending}>Cancel</Button>
          ) : null}
          <span className="muted" role="status">
            {changed.length > 0 ? `${changed.length} unsaved change${changed.length === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      </PermissionGuard>
    </form>
  );
}

export function NotificationsSection({ onNotify }: { onNotify: Notify }) {
  const query = useQuery({ queryKey: NOTIFICATIONS_QUERY_KEY, queryFn: listNotificationPreferences });

  if (query.isLoading) return <LoadingState label="Loading notification preferences..." />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : 'Failed to load notification preferences'}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (query.data.length === 0) {
    return (
      <SectionCard title="Notifications and alerts" subtitle="Choose which alerts you receive, how often, and when to stay quiet.">
        <EmptyState message="No notification alerts are available for your account yet." />
      </SectionCard>
    );
  }

  return <AlertsForm alerts={query.data} onNotify={onNotify} />;
}
