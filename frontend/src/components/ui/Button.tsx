import type { ComponentProps, MouseEvent } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';
export type ButtonSize = 'sm' | 'md' | 'touch';

export interface ButtonProps extends ComponentProps<'button'> {
  /** `danger` belongs in confirm dialogs only; `danger-ghost` in row menus. */
  variant?: ButtonVariant;
  /** `sm` is for desktop table actions only. */
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-quiet',
  danger: 'btn-danger',
  'danger-ghost': 'btn-danger-ghost',
};

const SIZE_CLASS: Record<ButtonSize, string> = { sm: 'btn-sm', md: '', touch: 'btn-touch' };

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  className = '',
  onClick,
  children,
  ...props
}: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Stays focusable while loading, so it must swallow the click (and the form submit) itself.
    if (loading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  return (
    <button
      {...props}
      type={type}
      className={['btn', VARIANT_CLASS[variant], SIZE_CLASS[size], className].filter(Boolean).join(' ')}
      aria-busy={loading || undefined}
      aria-disabled={loading || props['aria-disabled'] || undefined}
      onClick={handleClick}
    >
      {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ComponentProps<'button'> {
  'aria-label': string;
}

export function IconButton({ className = '', type = 'button', ...props }: IconButtonProps) {
  return <button {...props} type={type} className={`icon-btn ${className}`.trim()} />;
}
