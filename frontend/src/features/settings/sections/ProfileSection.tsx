import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getProfile, updateProfile } from '../../../services/api/me';
import { Button, ErrorState, LoadingState } from '../../../components/common/ui';
import { FormField, Input } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';
import { useAuthorization } from '../../../security/useAuthorization';
import { useAuth } from '../../../context/AuthContext';
import { formatTimestamp, humanize, roleLabel } from '../formatting';

export const PROFILE_QUERY_KEY = ['me', 'profile'] as const;
const NAME_MAX_LENGTH = 100;

export function validateDisplayName(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'Name is required.';
  if (trimmed.length > NAME_MAX_LENGTH) return `Name must be at most ${NAME_MAX_LENGTH} characters.`;
  return undefined;
}

interface Props {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function ProfileSection({ onNotify }: Props) {
  const client = useQueryClient();
  const { can } = useAuthorization();
  const { refreshSession } = useAuth();
  const canUpdate = can('profile.update.self');
  const query = useQuery({ queryKey: PROFILE_QUERY_KEY, queryFn: getProfile });
  // `null` means "not editing": the field shows the saved name, so there is nothing to sync.
  const [draft, setDraft] = useState<string | null>(null);

  const saveMut = useMutation({
    mutationFn: (name: string) => updateProfile({ name }),
    onSuccess: async (saved) => {
      client.setQueryData(PROFILE_QUERY_KEY, saved);
      setDraft(null);
      onNotify('Profile updated.');
      await refreshSession(); // keep the name shown in the app shell in step with the server
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  if (query.isLoading) return <LoadingState label="Loading profile..." />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : 'Failed to load profile'}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const profile = query.data;
  const name = draft ?? profile.name;
  const dirty = name.trim() !== profile.name;
  const error = draft === null ? undefined : validateDisplayName(name);

  const submit = () => {
    if (!dirty || error || saveMut.isPending) return;
    saveMut.mutate(name.trim());
  };

  return (
    <SectionCard title="Profile" subtitle="Your account identity. Only your display name can be changed here.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        noValidate
      >
        <div className="form-grid">
          <FormField label="Display name" error={error}>
            <Input
              aria-label="Display name"
              value={name}
              readOnly={!canUpdate}
              onChange={(e) => setDraft(e.target.value)}
              autoComplete="name"
            />
          </FormField>
        </div>

        <dl className="readonly-list">
          <div>
            <dt>Email address</dt>
            <dd>
              {profile.email}
              <span className="field-hint" id="profile-email-help">
                Email changes require verification and aren&apos;t supported yet
              </span>
            </dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{roleLabel(profile.role)}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{humanize(profile.status)}</dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{formatTimestamp(profile.createdAt)}</dd>
          </div>
          <div>
            <dt>Last sign-in</dt>
            <dd>{formatTimestamp(profile.lastLoginAt)}</dd>
          </div>
        </dl>

        <PermissionGuard permission="profile.update.self">
          <div className="inline-actions settings-actions">
            <Button type="submit" disabled={!dirty || Boolean(error) || saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save profile'}
            </Button>
            {dirty ? (
              <Button variant="ghost" onClick={() => setDraft(null)} disabled={saveMut.isPending}>Cancel</Button>
            ) : null}
          </div>
        </PermissionGuard>
      </form>
    </SectionCard>
  );
}
