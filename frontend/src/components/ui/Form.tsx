import { cloneElement, isValidElement, useId, type ComponentProps, type ReactNode } from 'react';

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`field ${className}`.trim()} {...props} />;
}

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select className={`field ${className}`.trim()} {...props} />;
}

export function Checkbox({ label, className = '', ...props }: ComponentProps<'input'> & { label: ReactNode }) {
  return (
    <label className={`checkbox ${className}`.trim()}>
      <input {...props} type="checkbox" />
      <span>{label}</span>
    </label>
  );
}

/** Client-side ceiling until the server rejects oversized amounts (BD-12): 1,00,00,00,000.00. */
export const MAX_MONEY = 1_000_000_000;

export function MoneyInput({ className = '', ...props }: ComponentProps<'input'>) {
  return (
    <span className="money-input">
      <span className="money-prefix" aria-hidden="true">
        ₹
      </span>
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        max={MAX_MONEY}
        className={`field ${className}`.trim()}
        {...props}
      />
    </span>
  );
}

interface ControlProps {
  id?: string;
  required?: boolean;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

export function Field({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const generatedId = useId();
  const errorId = `${generatedId}-error`;
  const hintId = `${generatedId}-hint`;
  // Associate the label, hint and error text with the control so assistive technology and
  // label-based selectors can find it. A control that already has an id keeps it.
  const describedBy = [hint ? hintId : '', error ? errorId : ''].filter(Boolean).join(' ');
  const control = isValidElement<ControlProps>(children)
    ? cloneElement(children, {
        id: children.props.id ?? generatedId,
        required: required ?? children.props.required,
        'aria-describedby': describedBy || children.props['aria-describedby'],
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })
    : children;
  const controlId = isValidElement<ControlProps>(children) ? (children.props.id ?? generatedId) : generatedId;
  return (
    <div>
      <label className="field-label" htmlFor={controlId}>
        {required ? `${label} (required)` : label}
      </label>
      {control}
      {hint ? <span id={hintId} className="field-hint">{hint}</span> : null}
      {error ? <span id={errorId} className="field-error">{error}</span> : null}
    </div>
  );
}
