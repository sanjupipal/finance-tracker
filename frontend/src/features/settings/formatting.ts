import { formatShortDate } from '../../lib/format/date';

/** "19 Dec, 4:27 am": local time, date ordered by the preference; "—" when absent or unparseable. */
export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  const time = parsed.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${formatShortDate(parsed)}, ${time}`;
}

export function humanize(code: string): string {
  const words = code.toLowerCase().replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : code;
}

const SECURITY_EVENT_LABELS: Readonly<Record<string, string>> = {
  LOGIN_SUCCESS: 'Signed in',
  LOGIN_FAILED: 'Failed sign-in attempt',
  LOGOUT: 'Signed out',
  PASSWORD_CHANGED: 'Password changed',
  PASSWORD_CHANGE_FAILED: 'Password change failed',
  PROFILE_UPDATED: 'Profile updated',
  SESSION_REVOKED: 'Device signed out',
  ROLE_CHANGED: 'Account role changed',
};

export function securityEventLabel(eventType: string): string {
  return Object.hasOwn(SECURITY_EVENT_LABELS, eventType) ? SECURITY_EVENT_LABELS[eventType] : humanize(eventType);
}

const ROLE_LABELS: Readonly<Record<string, string>> = { ADMIN: 'Administrator', USER: 'Member' };

export function roleLabel(role: string): string {
  return Object.hasOwn(ROLE_LABELS, role) ? ROLE_LABELS[role] : humanize(role);
}

/** Plain words for the codes the server puts into a section's status summary. */
export function readableSummary(summary: string): string {
  return summary
    .replace(/\bGmail: ([A-Z][A-Z_]*)\b/, (_match, code: string) =>
      code === 'DISCONNECTED' ? 'Gmail: not connected' : `Gmail: ${humanize(code).toLowerCase()}`,
    )
    .replace('OAuth key MISSING', 'Gmail sign-in encryption not set up')
    .replace('OAuth key SET', 'Gmail sign-in encryption set up');
}

/** `oauthKeyConfigured` -> "Oauth key configured". */
export function keyLabel(key: string): string {
  return humanize(key.replace(/([a-z0-9])([A-Z])/g, '$1 $2'));
}
