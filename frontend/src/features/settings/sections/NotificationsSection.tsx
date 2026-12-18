import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  listNotificationPreferences,
  updateNotificationPreference,
  type NotificationPreferenceDto,
} from '../../../services/api/me';
import { Badge, Button, EmptyState, ErrorState, LoadingState } from '../../../components/common/ui';
import { FormField, Input, Select } from '../../../components/common/FormInput';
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
  canUpdate: boolean;
  onNotify: Notify;
}

function AlertRow({ alert, canUpdate, onNotify }: RowProps) {
  const client = useQueryClient();
  // `null` = pristine: the controls show the saved server values.
  const [edited, setEdited] = useState<AlertDraft | null>(null);
  const draft = edited ?? toAlertDraft(alert);
  const errors = validateAlertDraft(alert, draft);
  const patch = diffAlert(alert, draft);
  const dirty = Object.keys(patch).length > 0;
  const idPrefix = `alert-${alert.alertKey}`;

  const saveMut = useMutation({
    mutationFn: () => updateNotificationPreference(alert.alertKey, patch),
    onSuccess: (saved) => {
      // Reflect exactly what the server stored.
      client.setQueryData<NotificationPreferenceDto[]>(NOTIFICATIONS_QUERY_KEY, (list) =>
        list?.map((item) => (item.alertKey === saved.alertKey ? saved : item)),
      );
      setEdited(null);
      onNotify(`"${alert.label}" alert saved.`);
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const change = (next: Partial<AlertDraft>) => setEdited({ ...draft, ...next });
  const disabled = !canUpdate || saveMut.isPending;
  const invalid = Object.keys(errors).length > 0;

  return (
    <div style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }} data-alert-key={alert.alertKey}>
      <div className="flex-between" style={{ marginBottom: 10 }}>
        <div>
          <div className="strong">{alert.label}</div>
          {alert.description ? <div className="muted">{alert.description}</div> : null}
        </div>
        <label className="chip-check">
          <input
            type="checkbox"
            aria-label={`${alert.label} active`}
            checked={draft.enabled}
            disabled={disabled}
            onChange={(e) => change({ enabled: e.target.checked })}
          />
          <span>Active</span>
        </label>
      </div>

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
              onChange={(e) => change({ threshold: e.target.value })}
            />
          </FormField>
        ) : null}
        <FormField label="Frequency">
          <Select
            id={`${idPrefix}-frequency`}
            aria-label={`${alert.label} frequency`}
            value={draft.frequency}
            disabled={disabled}
            onChange={(e) => change({ frequency: e.target.value })}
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
            onChange={(e) => change({ quietHoursStart: e.target.value })}
          />
        </FormField>
        <FormField label="Quiet hours until" error={errors.quietHoursEnd}>
          <Input
            id={`${idPrefix}-quiet-end`}
            aria-label={`${alert.label} quiet hours end`}
            type="time"
            value={draft.quietHoursEnd}
            disabled={disabled}
            onChange={(e) => change({ quietHoursEnd: e.target.value })}
          />
        </FormField>
      </div>

      <div className="inline-actions" style={{ marginTop: 12 }}>
        <label className="chip-check">
          <input
            type="checkbox"
            aria-label={`${alert.label} in-app`}
            checked={draft.inAppEnabled}
            disabled={disabled}
            onChange={(e) => change({ inAppEnabled: e.target.checked })}
          />
          <span>In-App</span>
        </label>
        <label className="chip-check">
          <input
            type="checkbox"
            aria-label={`${alert.label} email`}
            checked={draft.emailEnabled}
            disabled={disabled}
            onChange={(e) => change({ emailEnabled: e.target.checked })}
          />
          <span>Email</span>
        </label>
        <PermissionGuard permission="notifications.update.self">
          <Button size="sm" onClick={() => saveMut.mutate()} disabled={!dirty || invalid || saveMut.isPending}>
            {saveMut.isPending ? 'Saving...' : 'Save'}
          </Button>
          {dirty ? <Button size="sm" variant="ghost" onClick={() => setEdited(null)} disabled={saveMut.isPending}>Cancel</Button> : null}
        </PermissionGuard>
      </div>
    </div>
  );
}

export function NotificationsSection({ onNotify }: { onNotify: Notify }) {
  const { can } = useAuthorization();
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
      <SectionCard title="Notifications & Alerts" subtitle="Choose which alerts you receive, how often, and when to stay quiet.">
        <EmptyState message="No notification alerts are available for your account yet." />
      </SectionCard>
    );
  }

  const canUpdate = can('notifications.update.self');
  return (
    <div className="stack-md">
      {groupByCategory(query.data).map(([category, alerts], index) => (
        <SectionCard
          key={category}
          title={categoryTitle(category)}
          subtitle={index === 0 ? 'Choose which alerts you receive, how often, and when to stay quiet.' : undefined}
          right={<Badge>{alerts.length}</Badge>}
        >
          <div className="stack-md">
            {alerts.map((alert) => (
              <AlertRow key={alert.alertKey} alert={alert} canUpdate={canUpdate} onNotify={onNotify} />
            ))}
          </div>
        </SectionCard>
      ))}
    </div>
  );
}
