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
          <FormField label="Display Name" error={error}>
            <Input
              aria-label="Display Name"
              value={name}
              readOnly={!canUpdate}
              onChange={(e) => setDraft(e.target.value)}
              autoComplete="name"
            />
          </FormField>
          <div>
            <FormField label="Email Address">
              <Input
                aria-label="Email Address"
                type="email"
                value={profile.email}
                readOnly
                aria-readonly="true"
                aria-describedby="profile-email-help"
              />
            </FormField>
            <p id="profile-email-help" className="muted" style={{ margin: '4px 0 0', fontSize: 11.5 }}>
              Email changes require verification and aren&apos;t supported yet
            </p>
          </div>
          <FormField label="Role">
            <Input aria-label="Role" value={roleLabel(profile.role)} readOnly aria-readonly="true" />
          </FormField>
          <FormField label="Status">
            <Input aria-label="Status" value={humanize(profile.status)} readOnly aria-readonly="true" />
          </FormField>
          <FormField label="Member Since">
            <Input aria-label="Member Since" value={formatTimestamp(profile.createdAt)} readOnly aria-readonly="true" />
          </FormField>
          <FormField label="Last Sign-in">
            <Input aria-label="Last Sign-in" value={formatTimestamp(profile.lastLoginAt)} readOnly aria-readonly="true" />
          </FormField>
        </div>

        <PermissionGuard permission="profile.update.self">
          <div className="inline-actions" style={{ marginTop: 18 }}>
            <Button type="submit" disabled={!dirty || Boolean(error) || saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save Profile'}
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
