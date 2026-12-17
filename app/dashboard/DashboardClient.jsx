'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import styles from '../portal.module.css';
import { api, timeAgo } from '../../lib/client';
import { formatDate, money } from '../../lib/venues';

const STATUS_TEXT = {
  Pending: 'Waiting for the venue manager to approve',
  Approved: 'Approved – your event is registered',
  Rejected: 'Not approved',
};

export default function DashboardClient() {
  const [user, setUser] = useState(null);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const load = useCallback(async () => {
    try {
      const session = await api('/api/auth/session');
      if (!session.user) {
        window.location.replace('/account?next=/dashboard');
        return;
      }
      setUser(session.user);
      const [mine, notes] = await Promise.all([api('/api/me/bookings'), api('/api/me/notifications')]);
      setBookings(mine.bookings);
      setNotifications(notes.notifications);
      setState('ready');
    } catch (err) {
      setError(err.message);
      setState('error');
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 20000);
    return () => window.clearInterval(id);
  }, [load]);

  async function markRead() {
    await api('/api/me/notifications', { method: 'PATCH' }).catch(() => {});
    setNotifications((current) => current.map((note) => ({ ...note, read: true })));
  }

  async function signOut() {
    await api('/api/auth/session', { method: 'DELETE' }).catch(() => {});
    window.location.assign('/events');
  }

  const unread = notifications.filter((note) => !note.read).length;
  const due = bookings
    .filter((b) => b.status === 'Approved')
    .reduce((sum, b) => sum + Math.max(0, b.estimatedAmount - (b.amountPaid || 0)), 0);

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link className={styles.brand} href="/">KSIJ Mumbai</Link>
        <div className={styles.links}>
          <Link className={styles.buttonGhost} href="/events">Events</Link>
          <Link className={styles.buttonGold} href="/events#venue-booking">Book a venue</Link>
          <button type="button" className={styles.buttonGhost} onClick={signOut}>Sign out</button>
        </div>
      </div>

      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>My account</p>
          <h1 className={styles.title}>{user ? `Salaam, ${user.name.split(' ')[0]}` : 'My bookings'}</h1>
          <p className={styles.subtitle}>Track your venue requests, approvals and Hadiya payments.</p>
        </div>
      </header>

      {state === 'loading' && <p role="status">Loading your bookings…</p>}
      {state === 'error' && <p className={styles.error} role="alert">{error}</p>}

      {state === 'ready' && (
        <>
          <section className={styles.stats}>
            <article className={styles.stat}><span>Requests</span><strong>{bookings.length}</strong></article>
            <article className={styles.stat}><span>Pending</span><strong>{bookings.filter((b) => b.status === 'Pending').length}</strong></article>
            <article className={styles.stat}><span>Approved</span><strong>{bookings.filter((b) => b.status === 'Approved').length}</strong></article>
            <article className={styles.stat}><span>Hadiya due</span><strong>{money(due)}</strong></article>
          </section>

          <div className={styles.grid2}>
            <section className={styles.panel}>
              <div className={styles.panelHeader}>
                <h2>My event requests</h2>
              </div>
              {bookings.length === 0 ? (
                <div>
                  <p className={styles.muted}>You haven’t requested a venue yet.</p>
                  <Link className={styles.button} href="/events#venue-booking">Request a venue</Link>
                </div>
              ) : (
                <div className={styles.bookingList}>
                  {bookings.map((booking) => {
                    const balance = Math.max(0, booking.estimatedAmount - (booking.amountPaid || 0));
                    return (
                      <article key={booking.id} className={styles.bookingCard} data-status={booking.status}>
                        <div className={styles.row}>
                          <span className={`${styles.badge} ${styles[booking.status]}`}>{booking.status}</span>
                          <span className={styles.muted}>{booking.reference} · {booking.eventType}</span>
                        </div>
                        <h3>{booking.eventTitle}</h3>
                        <div className={styles.metaRow}>
                          <span>{booking.venue} · {booking.facility}</span>
                          <span>{formatDate(booking.date)}</span>
                          <span>{booking.slotLabel}</span>
                        </div>
                        <p className={styles.muted} style={{ margin: '8px 0 0' }}>{STATUS_TEXT[booking.status]}</p>
                        {booking.adminNote && <p className={styles.muted} style={{ margin: '4px 0 0' }}>Note: {booking.adminNote}</p>}

                        {booking.status === 'Approved' && (
                          <div className={styles.payBox}>
                            {balance > 0 ? (
                              <>
                                <strong>Please pay {money(balance)}</strong> to the {booking.venue} venue manager
                                {booking.amountPaid > 0 ? ` (${money(booking.amountPaid)} already received)` : ''}.
                                Your booking is confirmed once the Hadiya is received.
                              </>
                            ) : (
                              <>Hadiya of {money(booking.estimatedAmount)} received. JazakAllah – your booking is confirmed.</>
                            )}
                          </div>
                        )}
                        {booking.status === 'Pending' && (
                          <p className={styles.muted} style={{ margin: '8px 0 0' }}>Estimated Hadiya: {money(booking.estimatedAmount)}</p>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHeader}>
                <h2>Notifications {unread > 0 && <span className={styles.countBubble}>{unread}</span>}</h2>
                {unread > 0 && <button type="button" className={styles.buttonGhost} onClick={markRead}>Mark all read</button>}
              </div>
              {notifications.length === 0 ? (
                <p className={styles.muted}>No notifications yet.</p>
              ) : (
                <div className={styles.notes}>
                  {notifications.map((note) => (
                    <div key={note.id} className={note.read ? styles.note : styles.noteUnread}>
                      <strong>{note.title}</strong>
                      {note.message}
                      <div className={styles.noteTime}>{timeAgo(note.createdAt)}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
