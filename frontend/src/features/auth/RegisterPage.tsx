import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/http/client';
import { FormField, Input } from '../../components/common/FormInput';
import { Button } from '../../components/ui/Button';
import { AuthLayout } from './AuthLayout';

type FieldErrors = Partial<Record<'name' | 'email' | 'password' | 'confirmPassword', string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(values: { name: string; email: string; password: string; confirmPassword: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!values.name.trim()) errors.name = 'Name is required.';
  if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  if (values.password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
    errors.password = 'Password must include a letter and a number.';
  }
  if (values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

export function RegisterPage() {
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  function update(field: keyof typeof values, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const errors = validate(values);
    setFieldErrors(errors);
    setServerError(null);
    const firstInvalid = Object.keys(errors)[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLInputElement>(`input[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        confirmPassword: values.confirmPassword,
      });
      // Sign in immediately so the new account lands in the app with a session.
      await login(values.email.trim(), values.password);
      navigate('/', { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setFieldErrors({ email: 'An account with this email already exists.' });
      } else if (caught instanceof ApiError && caught.status === 400) {
        setServerError('Please check the highlighted details and try again.');
      } else {
        setServerError('Unable to create your account right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <h1 className="card-title">Create your account</h1>
      <p className="card-sub-text">Next, you&apos;ll add your balances, income and a budget.</p>
      <form ref={formRef} onSubmit={handleSubmit} noValidate>
        <FormField label="Name" error={fieldErrors.name}>
          <Input name="name" autoComplete="name" value={values.name} onChange={(e) => update('name', e.target.value)} />
        </FormField>
        <FormField label="Email" error={fieldErrors.email}>
          <Input name="email" type="email" autoComplete="email" value={values.email} onChange={(e) => update('email', e.target.value)} />
        </FormField>
        <FormField label="Password" error={fieldErrors.password}>
          <Input name="password" type="password" autoComplete="new-password" value={values.password} onChange={(e) => update('password', e.target.value)} />
        </FormField>
        <FormField label="Confirm password" error={fieldErrors.confirmPassword}>
          <Input name="confirmPassword" type="password" autoComplete="new-password" value={values.confirmPassword} onChange={(e) => update('confirmPassword', e.target.value)} />
        </FormField>
        {serverError ? <p className="field-error" role="alert">{serverError}</p> : null}
        <Button type="submit" size="touch" loading={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
      <p className="card-sub-text">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
