import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { loginSchema, registerSchema } from '@life-os/shared';
import { useLogin, useRegister } from '../hooks/useAuth.js';
import { Button, Input, Label } from '../components/ui/primitives.jsx';
import { TurnstileWidget } from '../components/TurnstileWidget.jsx';

export default function Auth({ user, mode = 'login' }) {
  const isJoin = mode === 'join';
  const navigate = useNavigate();
  const login = useLogin();
  const registerMutation = useRegister();
  const [turnstileKey, setTurnstileKey] = useState(0);

  const form = useForm({
    resolver: zodResolver(isJoin ? registerSchema : loginSchema),
    defaultValues: isJoin
      ? { username: '', name: '', passcode: '', inviteCode: '', turnstileToken: '' }
      : { username: '', passcode: '' },
  });

  const handleTurnstileToken = useCallback(
    (token) => {
      form.setValue('turnstileToken', token, { shouldValidate: true });
    },
    [form],
  );

  if (user) {
    return <Navigate to="/today" replace />;
  }

  async function onSubmit(values) {
    try {
      if (isJoin) {
        await registerMutation.mutateAsync(values);
        toast.success('Welcome to 2027 Life-OS');
      } else {
        await login.mutateAsync(values);
      }
      navigate('/today', { replace: true });
    } catch (err) {
      if (err.errors) {
        for (const [field, message] of Object.entries(err.errors)) {
          form.setError(field, { message });
        }
      } else {
        toast.error(err.message || 'Authentication failed');
      }
      if (isJoin) {
        form.setValue('turnstileToken', '');
        setTurnstileKey((k) => k + 1);
      }
    }
  }

  const pending = isJoin ? registerMutation.isPending : login.isPending;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 inline-flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#14213D] font-display text-sm font-bold text-[#F2A61D]">
            27
          </div>
          <span className="font-display text-lg font-bold text-[var(--text)]">2027 Life-OS</span>
        </Link>

        <div className="flat-panel rounded-2xl p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-[var(--text)]">
            {isJoin ? 'Join your group' : 'Log in'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {isJoin
              ? 'Use your invite code and a 4 to 6 digit passcode.'
              : 'Enter your username and passcode to continue.'}
          </p>

          <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div>
              <Label htmlFor="auth-username">Username</Label>
              <Input
                id="auth-username"
                autoComplete="username"
                placeholder="e.g. anil_27"
                {...form.register('username')}
              />
              {form.formState.errors.username && (
                <p className="mt-1 text-xs text-[var(--rose-text)]">
                  {form.formState.errors.username.message}
                </p>
              )}
            </div>

            {isJoin && (
              <div>
                <Label htmlFor="auth-name">Name</Label>
                <Input
                  id="auth-name"
                  autoComplete="name"
                  placeholder="How friends know you"
                  {...form.register('name')}
                />
                {form.formState.errors.name && (
                  <p className="mt-1 text-xs text-[var(--rose-text)]">
                    {form.formState.errors.name.message}
                  </p>
                )}
              </div>
            )}

            <div>
              <Label htmlFor="auth-passcode">Passcode (4–6 digits)</Label>
              <Input
                id="auth-passcode"
                type="password"
                inputMode="numeric"
                autoComplete={isJoin ? 'new-password' : 'current-password'}
                placeholder="••••"
                maxLength={6}
                {...form.register('passcode')}
              />
              {form.formState.errors.passcode && (
                <p className="mt-1 text-xs text-[var(--rose-text)]">
                  {form.formState.errors.passcode.message}
                </p>
              )}
            </div>

            {isJoin && (
              <>
                <div>
                  <Label htmlFor="auth-invite">Invite code</Label>
                  <Input
                    id="auth-invite"
                    placeholder="Ask your group admin"
                    {...form.register('inviteCode')}
                  />
                  {form.formState.errors.inviteCode && (
                    <p className="mt-1 text-xs text-[var(--rose-text)]">
                      {form.formState.errors.inviteCode.message}
                    </p>
                  )}
                </div>

                <div>
                  <TurnstileWidget onToken={handleTurnstileToken} resetKey={turnstileKey} />
                  {form.formState.errors.turnstileToken && (
                    <p className="mt-1 text-xs text-[var(--rose-text)]">
                      {form.formState.errors.turnstileToken.message}
                    </p>
                  )}
                </div>
              </>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={pending}>
              {pending ? 'Please wait…' : isJoin ? 'Create account' : 'Log in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
            {isJoin ? (
              <>
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-[var(--text)] underline underline-offset-4"
                >
                  Log in
                </Link>
              </>
            ) : (
              <>
                New here?{' '}
                <Link
                  to="/join"
                  className="font-semibold text-[var(--text)] underline underline-offset-4"
                >
                  Join with invite code
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
