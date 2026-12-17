'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from '../portal.module.css';
import { api, safeNextPath } from '../../lib/client';
import { PHONE_PATTERN } from '../../lib/validation';

export default function AccountClient() {
  const [mode, setMode] = useState('login');
  const [next, setNext] = useState('/dashboard');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNext(safeNextPath(params.get('next')));
    if (params.get('mode') === 'register') setMode('register');

    // Already signed in? Go straight on.
    api('/api/auth/session')
      .then((data) => { if (data.user) window.location.replace(safeNextPath(params.get('next'))); })
      .catch(() => {});
  }, []);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'register') {
        await api('/api/auth/register', { method: 'POST', body: form });
      } else {
        await api('/api/auth/login', { method: 'POST', body: { email: form.email, password: form.password } });
      }
      window.location.assign(next);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link className={styles.brand} href="/">KSIJ Mumbai</Link>
        <div className={styles.links}>
          <Link className={styles.buttonGhost} href="/events">Events &amp; venues</Link>
        </div>
      </div>

      <section className={styles.card}>
        <p className={styles.eyebrow}>Member account</p>
        <h1 className={styles.title}>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className={styles.subtitle}>
          Sign in to request a venue for your Majlis or event and get notified when the venue manager approves it.
        </p>

        <div className={styles.tabs} role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? styles.tabActive : styles.tab} onClick={() => { setMode('login'); setError(''); }}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? styles.tabActive : styles.tab} onClick={() => { setMode('register'); setError(''); }}>
            Register
          </button>
        </div>

        <form className={styles.form} onSubmit={submit}>
          {mode === 'register' && (
            <>
              <label>
                Full name
                <input autoComplete="name" required minLength={2} maxLength={120} value={form.name} onChange={update('name')} />
              </label>
              <label>
                Phone
                <input type="tel" autoComplete="tel" required maxLength={20} pattern={PHONE_PATTERN} title="Enter at least 7 digits. Spaces and common phone punctuation are allowed." value={form.phone} onChange={update('phone')} />
              </label>
            </>
          )}
          <label>
            Email
            <input type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={update('email')} />
          </label>
          <label>
            Password
            <input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : 1} value={form.password} onChange={update('password')} />
            {mode === 'register' && <span className={styles.muted}>At least 8 characters.</span>}
          </label>

          {error && <p className={styles.error} role="alert">{error}</p>}

          <button className={styles.button} type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className={styles.muted} style={{ marginTop: 18 }}>
          Venue manager or Jamaat admin? <Link href="/admin">Admin sign in</Link>
        </p>
      </section>
    </main>
  );
}
