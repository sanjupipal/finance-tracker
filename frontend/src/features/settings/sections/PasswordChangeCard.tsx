import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { changePassword } from '../../../services/api/me';
import { ApiError } from '../../../services/http/client';
import { Button } from '../../../components/common/ui';
import { FormField, Input } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { SESSIONS_QUERY_KEY } from './SessionsCard';
import { ACTIVITY_QUERY_KEY } from './SecurityActivityCard';
import {
  EMPTY_PASSWORD_FORM,
  fieldForServerMessage,
  validatePasswordForm,
  type PasswordErrors,
  type PasswordField,
  type PasswordForm,
} from '../passwordPolicy';

interface Props {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const SUCCESS_MESSAGE = 'Password changed. Your other sessions were signed out.';

/** The server's message for API errors (incl. the 429 throttle text); never a raw network error ("Failed to fetch"). */
function passwordErrorMessage(error: Error): string {
  return error instanceof ApiError ? error.message : 'Unable to change the password right now. Please try again.';
}

export function PasswordChangeCard({ onNotify }: Props) {
  const client = useQueryClient();
  const [form, setForm] = useState<PasswordForm>(EMPTY_PASSWORD_FORM);
  const [serverErrors, setServerErrors] = useState<PasswordErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const mutation = useMutation({
    mutationFn: () => changePassword(form),
    onSuccess: async () => {
      setForm(EMPTY_PASSWORD_FORM);
      setServerErrors({});
      setFormError(null);
      setSuccess(true);
      onNotify(SUCCESS_MESSAGE);
      await Promise.all([
        client.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ACTIVITY_QUERY_KEY }),
      ]);
    },
    // A wrong current password is a 400 shown on its field. It never ends the session: only a 401
    // outside /auth does, and the backend answers 400 for this case by contract.
    onError: (e: Error) => {
      setSuccess(false);
      const field = e instanceof ApiError && e.status === 400 ? fieldForServerMessage(e.message) : null;
      if (field) {
        setServerErrors({ [field]: e.message });
        setFormError(null);
      } else {
        setServerErrors({});
        setFormError(passwordErrorMessage(e));
      }
    },
  });

  const clientErrors = validatePasswordForm(form);
  const valid = Object.keys(clientErrors).length === 0;
  const fieldError = (field: PasswordField): string | undefined =>
    serverErrors[field] ?? (form[field] === '' ? undefined : clientErrors[field]);

  const update = (field: PasswordField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => ({ ...current, [field]: undefined }));
    setSuccess(false);
  };

  return (
    <SectionCard title="Change Password" subtitle="Choose a strong password you do not use anywhere else.">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !mutation.isPending) mutation.mutate();
        }}
      >
        <div className="form-grid">
          <FormField label="Current Password" error={fieldError('currentPassword')}>
            <Input
              aria-label="Current Password"
              type="password"
              autoComplete="current-password"
              value={form.currentPassword}
              onChange={(e) => update('currentPassword', e.target.value)}
            />
          </FormField>
          <FormField label="New Password" error={fieldError('newPassword')}>
            <Input
              aria-label="New Password"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => update('newPassword', e.target.value)}
            />
          </FormField>
          <FormField label="Confirm New Password" error={fieldError('confirmPassword')}>
            <Input
              aria-label="Confirm New Password"
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => update('confirmPassword', e.target.value)}
            />
          </FormField>
        </div>
        <p className="muted" style={{ margin: '8px 0 0', fontSize: 11.5 }}>
          8-128 characters with at least one letter and one digit. Changing it signs out your other devices.
        </p>
        {formError ? <p className="field-error" role="alert">{formError}</p> : null}
        {success ? <p role="status" style={{ margin: '10px 0 0', color: 'var(--success)', fontWeight: 600 }}>{SUCCESS_MESSAGE}</p> : null}
        <div className="inline-actions" style={{ marginTop: 14 }}>
          <Button type="submit" disabled={!valid || mutation.isPending}>
            {mutation.isPending ? 'Changing...' : 'Change Password'}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
