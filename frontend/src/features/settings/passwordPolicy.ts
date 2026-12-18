/** Client-side mirror of the backend password policy (8-128 chars, a letter and a digit). */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export type PasswordField = keyof PasswordForm;
export type PasswordErrors = Partial<Record<PasswordField, string>>;

export const EMPTY_PASSWORD_FORM: PasswordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };

export function validatePasswordForm(form: PasswordForm): PasswordErrors {
  const errors: PasswordErrors = {};
  if (form.currentPassword === '') errors.currentPassword = 'Enter your current password.';
  const next = form.newPassword;
  if (next === '') {
    errors.newPassword = 'Enter a new password.';
  } else if (next.length < PASSWORD_MIN_LENGTH || next.length > PASSWORD_MAX_LENGTH) {
    errors.newPassword = `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters.`;
  } else if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) {
    errors.newPassword = 'Password must contain a letter and a digit.';
  } else if (next === form.currentPassword) {
    errors.newPassword = 'New password must be different from the current password.';
  }
  if (form.confirmPassword === '') errors.confirmPassword = 'Confirm your new password.';
  else if (form.confirmPassword !== next) errors.confirmPassword = 'Password confirmation does not match.';
  return errors;
}

/** Which field a backend 400 message belongs to; `null` when it is not field-specific. */
export function fieldForServerMessage(message: string): PasswordField | null {
  const text = message.toLowerCase();
  // "New password must be different from the current password" mentions both; it belongs to the new field.
  if (text.startsWith('new password')) return 'newPassword';
  if (text.includes('current password')) return 'currentPassword';
  if (text.includes('confirmation')) return 'confirmPassword';
  if (text.includes('new password') || text.startsWith('password must')) return 'newPassword';
  return null;
}
