import { useState } from 'react';
import { supabase } from '../services/supabaseService';
import { GoogleIcon } from './icons';

type Mode = 'signin' | 'signup';

const Auth = () => {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!email || !password) {
      setStatus('Please provide both email and password.');
      return;
    }
    try {
      setIsSubmitting(true);
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setStatus('Signed in successfully. Redirecting…');
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setStatus('Account created. Please check your inbox to confirm the email.');
      }
    } catch (error: any) {
      setStatus(error.message ?? 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email) {
      setStatus('Enter your email first so we know where to send the reset link.');
      return;
    }
    try {
      setIsSubmitting(true);
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      setStatus('Password reset link sent! Please check your inbox.');
    } catch (error: any) {
      setStatus(error.message ?? 'Failed to start password reset. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setIsSubmitting(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (error: any) {
      setStatus(error.message ?? 'Google sign-in failed. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-eburon-bg via-[#0a0f1c] to-eburon-panel text-white flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-eburon-panel/80 backdrop-blur-xl border border-eburon-border rounded-3xl shadow-2xl p-8 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Welcome back to Eburon Studio</h1>
          <p className="text-eburon-fg/70">
            {mode === 'signin'
              ? 'Sign in to access dashboards, dialers, and analytics.'
              : 'Create an account to start building experiences.'}
          </p>
        </div>

        <div className="flex gap-2 bg-eburon-bg/60 border border-eburon-border rounded-xl p-1">
          <button
            className={`flex-1 py-2 rounded-lg font-semibold transition ${
              mode === 'signin' ? 'bg-eburon-accent text-white' : 'text-eburon-fg/70'
            }`}
            onClick={() => setMode('signin')}
          >
            Sign In
          </button>
          <button
            className={`flex-1 py-2 rounded-lg font-semibold transition ${
              mode === 'signup' ? 'bg-eburon-accent text-white' : 'text-eburon-fg/70'
            }`}
            onClick={() => setMode('signup')}
          >
            Create Account
          </button>
        </div>

        <form className="space-y-4" onSubmit={handleAuth}>
          <div>
            <label htmlFor="email" className="text-sm font-semibold text-eburon-fg/80">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              placeholder="you@company.com"
              className="mt-1 w-full rounded-xl bg-eburon-bg/60 border border-eburon-border/70 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-semibold text-eburon-fg/80">
              Password
            </label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl bg-eburon-bg/60 border border-eburon-border/70 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-eburon-accent"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-eburon-accent hover:bg-eburon-accent-dark font-semibold transition disabled:opacity-50"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="w-full py-3 rounded-xl border border-eburon-border bg-transparent hover:bg-white/5 flex items-center justify-center gap-3 font-semibold transition disabled:opacity-50"
          disabled={isSubmitting}
        >
          <GoogleIcon className="w-5 h-5" />
          Continue with Google
        </button>

        <button
          type="button"
          onClick={handleResetPassword}
          className="w-full text-sm text-eburon-fg/60 hover:text-eburon-accent font-semibold transition disabled:opacity-50"
          disabled={isSubmitting}
        >
          Forgot password? Send me a reset link
        </button>

        {status && (
          <div className="text-sm text-eburon-fg/90 bg-eburon-bg/60 border border-eburon-border rounded-xl px-4 py-3">
            {status}
          </div>
        )}
      </div>
    </div>
  );
};

export default Auth;
