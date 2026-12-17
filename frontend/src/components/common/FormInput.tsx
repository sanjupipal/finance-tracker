import { cloneElement, isValidElement, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`field ${className}`.trim()} {...props} />;
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`field ${className}`.trim()} {...props} />;
}

export function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const generatedId = useId();
  const errorId = `${generatedId}-error`;
  // Associate the label (and any error text) with the control so assistive technology and
  // label-based selectors can find it. A control that already has an id keeps it.
  const control = isValidElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>(children)
    ? cloneElement(children, {
        id: children.props.id ?? generatedId,
        'aria-describedby': error ? errorId : children.props['aria-describedby'],
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })
    : children;
  const controlId = isValidElement<{ id?: string }>(children) ? (children.props.id ?? generatedId) : generatedId;
  return (
    <div>
      <label className="field-label" htmlFor={controlId}>{label}</label>
      {control}
      {error ? <span id={errorId} className="field-error">{error}</span> : null}
    </div>
  );
}
