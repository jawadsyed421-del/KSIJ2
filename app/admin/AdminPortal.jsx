'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import styles from '../portal.module.css';
import { api, timeAgo } from '../../lib/client';
import { EVENT_TYPES, RATES, TIME_SLOTS, VENUE_NAMES, formatDate, money } from '../../lib/venues';

const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank transfer', 'Cheque'];

export default function AdminPortal({ venueHint = null }) {
  const [admin, setAdmin] = useState(undefined); // undefined = checking
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/admin/session')
      .then((data) => setAdmin(data.admin))
      .catch((err) => { setError(err.message); setAdmin(null); });
  }, []);

  if (admin === undefined) {
    return <main className={styles.page}><p role="status">Checking your session…</p></main>;
  }
  if (!admin) return <AdminLogin venueHint={venueHint} onSignedIn={setAdmin} initialError={error} />;
  return <AdminDashboard admin={admin} onSignedOut={() => setAdmin(null)} />;
}

/* ------------------------------------------------------------------ */

function AdminLogin({ venueHint, onSignedIn, initialError }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/admin/session', { method: 'POST', body: { username, password } });
      onSignedIn(data.admin);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link className={styles.brand} href="/">KSIJ Mumbai</Link>
        <Link className={styles.buttonGhost} href="/events">Events</Link>
      </div>
      <section className={styles.card}>
        <p className={styles.eyebrow}>KSIJ Mumbai · Management</p>
        <h1 className={styles.title}>{venueHint ? `${venueHint} admin` : 'Admin sign in'}</h1>
        <p className={styles.subtitle}>
          {venueHint
            ? `Venue manager sign-in for ${venueHint}. Review event requests, approve slots and record Hadiya payments.`
            : 'Main KSIJ admin and venue managers sign in here.'}
        </p>
        <form className={styles.form} onSubmit={submit}>
          <label>
            Username
            <input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </section>
    </main>
  );
}

/* ------------------------------------------------------------------ */

function AdminDashboard({ admin, onSignedOut }) {
  const isSuper = admin.role === 'super';
  const [bookings, setBookings] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('requests');
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [venueFilter, setVenueFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    try {
      const requests = [api('/api/admin/bookings'), api('/api/admin/notifications')];
      if (isSuper) requests.push(api('/api/admin/overview'));
      const [data, notes, summary] = await Promise.all(requests);
      setBookings(data.bookings);
      setTransactions(data.transactions);
      setNotifications(notes.notifications);
      if (summary) setOverview(summary);
      setError('');
    } catch (err) {
      if (err.status === 401) onSignedOut();
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isSuper, onSignedOut]);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 15000);
    return () => window.clearInterval(id);
  }, [load]);

  async function signOut() {
    await api('/api/admin/session', { method: 'DELETE' }).catch(() => {});
    onSignedOut();
  }

  async function markRead() {
    await api('/api/admin/notifications', { method: 'PATCH' }).catch(() => {});
    setNotifications((current) => current.map((note) => ({ ...note, read: true })));
  }

  function replaceBooking(updated) {
    setBookings((current) => current.map((b) => (b.id === updated.id ? updated : b)));
    load();
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bookings
      .filter((b) => statusFilter === 'All' || b.status === statusFilter)
      .filter((b) => venueFilter === 'All' || b.venue === venueFilter)
      .filter((b) => !query || [b.eventTitle, b.hostName, b.applicantName, b.applicantEmail, b.reference]
        .some((value) => String(value || '').toLowerCase().includes(query)))
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  }, [bookings, statusFilter, venueFilter, search]);

  const collected = transactions.reduce((sum, t) => sum + t.amount, 0);
  const outstanding = bookings
    .filter((b) => b.status === 'Approved')
    .reduce((sum, b) => sum + Math.max(0, b.estimatedAmount - (b.amountPaid || 0)), 0);
  const unread = notifications.filter((n) => !n.read).length;
  const selected = bookings.find((b) => b.id === selectedId) || null;

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link className={styles.brand} href="/">KSIJ Mumbai</Link>
        <div className={styles.links}>
          <span className={styles.muted}>Signed in as <strong>{admin.displayName}</strong></span>
          <Link className={styles.buttonGhost} href="/events">Public events page</Link>
          <button type="button" className={styles.buttonGhost} onClick={signOut}>Sign out</button>
        </div>
      </div>

      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{isSuper ? 'Main admin · all venues' : `Venue manager · ${admin.venue}`}</p>
          <h1 className={styles.title}>{isSuper ? 'KSIJ Admin Dashboard' : `${admin.venue} Dashboard`}</h1>
          <p className={styles.subtitle}>
            {isSuper
              ? 'Every event, venue, collection and transaction across KSIJ.'
              : 'Approve or reject event requests for your venue and record Hadiya payments.'}
          </p>
        </div>
        <button type="button" className={styles.buttonGhost} onClick={load}>Refresh</button>
      </header>

      {error && <p className={styles.error} role="alert" style={{ marginBottom: 16 }}>{error}</p>}

      <section className={styles.stats}>
        <article className={styles.stat}><span>Pending review</span><strong>{bookings.filter((b) => b.status === 'Pending').length}</strong></article>
        <article className={styles.stat}><span>Approved</span><strong>{bookings.filter((b) => b.status === 'Approved').length}</strong></article>
        <article className={styles.stat}><span>Collected</span><strong>{money(collected)}</strong></article>
        <article className={styles.stat}><span>Outstanding</span><strong>{money(outstanding)}</strong></article>
      </section>

      {isSuper && (
        <div className={styles.tabs} style={{ marginBottom: 20, maxWidth: 620 }}>
          {[
            ['requests', 'Events & requests'],
            ['money', 'Collections & transactions'],
            ['members', 'Members'],
          ].map(([key, label]) => (
            <button key={key} type="button" className={tab === key ? styles.tabActive : styles.tab} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
      )}

      {loading && <p role="status">Loading…</p>}

      {!loading && tab === 'requests' && (
        <div className={styles.grid2}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Event requests</h2>
              <div className={styles.row}>
                <input className={styles.input} style={{ width: 180 }} type="search" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search requests" />
                <select className={styles.input} style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
                  {['Pending', 'Approved', 'Rejected', 'All'].map((s) => <option key={s} value={s}>{s === 'All' ? 'All statuses' : s}</option>)}
                </select>
                {isSuper && (
                  <select className={styles.input} style={{ width: 'auto' }} value={venueFilter} onChange={(e) => setVenueFilter(e.target.value)} aria-label="Filter by venue">
                    <option value="All">All venues</option>
                    {VENUE_NAMES.map((v) => <option key={v}>{v}</option>)}
                  </select>
                )}
              </div>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Date &amp; slot</th>
                    {isSuper && <th>Venue</th>}
                    <th>Requested by</th>
                    <th className={styles.num}>Hadiya</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={isSuper ? 7 : 6} className={styles.muted}>No {statusFilter === 'All' ? '' : statusFilter.toLowerCase()} requests.</td></tr>
                  )}
                  {filtered.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.eventTitle}</strong><div className={styles.muted}>{b.eventType} · {b.reference}</div></td>
                      <td>{formatDate(b.date)}<div className={styles.muted}>{b.slotLabel}</div></td>
                      {isSuper && <td>{b.venue}<div className={styles.muted}>{b.facility}</div></td>}
                      <td>{b.hostName}<div className={styles.muted}>{b.contactPhone}</div></td>
                      <td className={styles.num}>{money(b.estimatedAmount)}{b.status === 'Approved' && <div className={styles.muted}>{b.paymentStatus}</div>}</td>
                      <td><span className={`${styles.badge} ${styles[b.status]}`}>{b.status}</span></td>
                      <td><button type="button" className={b.status === 'Pending' ? styles.button : styles.buttonGhost} onClick={() => setSelectedId(b.id)}>{b.status === 'Pending' ? 'Review' : 'Open'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Notifications {unread > 0 && <span className={styles.countBubble}>{unread}</span>}</h2>
              {unread > 0 && <button type="button" className={styles.buttonGhost} onClick={markRead}>Mark all read</button>}
            </div>
            {notifications.length === 0 ? <p className={styles.muted}>No notifications yet.</p> : (
              <div className={styles.notes}>
                {notifications.map((note) => (
                  <div key={note.id} className={note.read ? styles.note : styles.noteUnread}>
                    <strong>{note.title}</strong>
                    {note.message}
                    <div className={styles.row} style={{ justifyContent: 'space-between' }}>
                      <span className={styles.noteTime}>{timeAgo(note.createdAt)}</span>
                      {note.bookingId && bookings.some((b) => b.id === note.bookingId) && (
                        <button type="button" className={styles.buttonGhost} style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }} onClick={() => setSelectedId(note.bookingId)}>View</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {!loading && isSuper && tab === 'money' && overview && (
        <>
          <section className={styles.panel}>
            <div className={styles.panelHeader}><h2>By venue</h2></div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr><th>Venue</th><th className={styles.num}>Requests</th><th className={styles.num}>Pending</th><th className={styles.num}>Approved</th><th className={styles.num}>Upcoming</th><th className={styles.num}>Billed</th><th className={styles.num}>Collected</th><th className={styles.num}>Outstanding</th></tr>
                </thead>
                <tbody>
                  {overview.venues.map((v) => (
                    <tr key={v.venue}>
                      <td><strong>{v.venue}</strong></td>
                      <td className={styles.num}>{v.total}</td>
                      <td className={styles.num}>{v.pending}</td>
                      <td className={styles.num}>{v.approved}</td>
                      <td className={styles.num}>{v.upcoming}</td>
                      <td className={styles.num}>{money(v.billed)}</td>
                      <td className={styles.num}>{money(v.collected)}</td>
                      <td className={styles.num}>{money(v.outstanding)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className={styles.panel}>
            <div className={styles.panelHeader}><h2>Transactions</h2><span className={styles.muted}>{transactions.length} payments · {money(collected)}</span></div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>Date</th><th>Booking</th><th>Venue</th><th>Paid by</th><th>Method</th><th>Reference</th><th>Received by</th><th className={styles.num}>Amount</th></tr></thead>
                <tbody>
                  {transactions.length === 0 && <tr><td colSpan={8} className={styles.muted}>No payments recorded yet.</td></tr>}
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td>{new Date(t.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td>{t.eventTitle}<div className={styles.muted}>{t.bookingReference}</div></td>
                      <td>{t.venue}</td>
                      <td>{t.payerName}</td>
                      <td>{t.method}</td>
                      <td>{t.reference || '—'}</td>
                      <td>{t.receivedBy}</td>
                      <td className={styles.num}><strong>{money(t.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {!loading && isSuper && tab === 'members' && overview && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}><h2>Registered members</h2><span className={styles.muted}>{overview.users.length} accounts</span></div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th className={styles.num}>Requests</th></tr></thead>
              <tbody>
                {overview.users.length === 0 && <tr><td colSpan={5} className={styles.muted}>No members yet.</td></tr>}
                {overview.users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td><td>{u.email}</td><td>{u.phone}</td>
                    <td>{new Date(u.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</td>
                    <td className={styles.num}>{u.bookings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selected && (
        <BookingModal
          booking={selected}
          isSuper={isSuper}
          transactions={transactions.filter((t) => t.bookingId === selected.id)}
          clash={bookings.find((b) => b.id !== selected.id && b.status === 'Approved' && b.venue === selected.venue && b.date === selected.date && b.slotId === selected.slotId)}
          onClose={() => setSelectedId(null)}
          onUpdated={replaceBooking}
        />
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */

function BookingModal({ booking, isSuper, transactions, clash, onClose, onUpdated }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const balance = Math.max(0, booking.estimatedAmount - (booking.amountPaid || 0));
  const [payment, setPayment] = useState({ amount: String(balance || ''), method: 'Cash', reference: '' });
  const [editing, setEditing] = useState(false);
  const [changes, setChanges] = useState({});

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function act(action, extra = {}) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await api('/api/admin/bookings', { method: 'PATCH', body: { id: booking.id, action, note, ...extra } });
      onUpdated(data.booking);
      setMessage({
        approve: 'Approved. The member has been notified to pay the Hadiya.',
        reject: 'Rejected. The member has been notified.',
        payment: 'Payment recorded.',
        edit: 'Booking updated. The member has been notified.',
      }[action]);
      if (action === 'edit') { setEditing(false); setChanges({}); }
      if (action === 'payment') setPayment((p) => ({ ...p, reference: '' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const draft = { ...booking, ...changes };
  const setChange = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setChanges((current) => {
      const nextChanges = { ...current, [field]: value };
      if (field === 'venue') {
        nextChanges.facility = Object.keys(RATES[value])[0];
        nextChanges.arrangement = 'Food Packet';
      }
      return nextChanges;
    });
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="booking-title" onClick={(e) => e.stopPropagation()}>
        <div className={styles.panelHeader} style={{ marginBottom: 0 }}>
          <div>
            <p className={styles.eyebrow}>{booking.reference} · {booking.eventType}</p>
            <h2 id="booking-title" className={styles.title} style={{ fontSize: 26 }}>{booking.eventTitle}</h2>
          </div>
          <button type="button" className={styles.buttonGhost} onClick={onClose} aria-label="Close">Close</button>
        </div>

        <div className={styles.row} style={{ marginTop: 10 }}>
          <span className={`${styles.badge} ${styles[booking.status]}`}>{booking.status}</span>
          {booking.status === 'Approved' && <span className={`${styles.badge} ${styles[booking.paymentStatus.split(' ')[0]]}`}>{booking.paymentStatus}</span>}
          {booking.decidedBy && <span className={styles.muted}>by {booking.decidedBy} · {timeAgo(booking.decidedAt)}</span>}
        </div>

        {!editing ? (
          <dl className={styles.detailGrid}>
            <div><dt>Venue</dt><dd>{booking.venue} · {booking.facility}</dd></div>
            <div><dt>Date &amp; slot</dt><dd>{formatDate(booking.date)}<br />{booking.slotLabel}</dd></div>
            <div><dt>Host / organiser</dt><dd>{booking.hostName}</dd></div>
            <div><dt>Contact</dt><dd>{booking.contactPhone}<br />{booking.applicantEmail}</dd></div>
            <div><dt>Account holder</dt><dd>{booking.applicantName}</dd></div>
            <div><dt>Arrangement</dt><dd>{booking.arrangement} · {booking.airConditioning ? 'With AC' : 'Without AC'}{booking.extraHours ? ' · +1 AC hour' : ''}</dd></div>
            <div><dt>Expected guests</dt><dd>{booking.expectedGuests || '—'}</dd></div>
            <div><dt>Hadiya</dt><dd>{money(booking.estimatedAmount)}{booking.amountPaid > 0 && <> · paid {money(booking.amountPaid)}</>}</dd></div>
            <div style={{ gridColumn: '1 / -1' }}><dt>About the event</dt><dd>{booking.description || '—'}</dd></div>
            {booking.adminNote && <div style={{ gridColumn: '1 / -1' }}><dt>Admin note</dt><dd>{booking.adminNote}</dd></div>}
            <div><dt>Requested</dt><dd>{new Date(booking.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
          </dl>
        ) : (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <label>Event title<input value={draft.eventTitle} onChange={setChange('eventTitle')} /></label>
              <label>Event type<select value={draft.eventType} onChange={setChange('eventType')}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label>Host<input value={draft.hostName} onChange={setChange('hostName')} /></label>
              <label>Contact phone<input value={draft.contactPhone} onChange={setChange('contactPhone')} /></label>
              <label>Venue<select value={draft.venue} onChange={setChange('venue')}>{VENUE_NAMES.map((v) => <option key={v}>{v}</option>)}</select></label>
              <label>Facility<select value={draft.facility} onChange={setChange('facility')}>{Object.keys(RATES[draft.venue]).map((f) => <option key={f}>{f}</option>)}</select></label>
              <label>Arrangement<select value={draft.arrangement} onChange={setChange('arrangement')}>{Object.keys(RATES[draft.venue][draft.facility] || {}).map((a) => <option key={a}>{a}</option>)}</select></label>
              <label>Date<input type="date" value={draft.date} onChange={setChange('date')} /></label>
              <label>Time slot<select value={draft.slotId} onChange={setChange('slotId')}>{TIME_SLOTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
              <label>Hadiya (₹)<input type="number" min={0} value={draft.estimatedAmount} onChange={setChange('estimatedAmount')} /></label>
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" style={{ width: 'auto', minHeight: 0 }} checked={Boolean(draft.airConditioning)} onChange={setChange('airConditioning')} /> With AC
            </label>
            <label>About the event<textarea value={draft.description} onChange={setChange('description')} /></label>
            <label>Admin note<textarea value={draft.adminNote} onChange={setChange('adminNote')} /></label>
            <div className={styles.row}>
              <button type="button" className={styles.button} disabled={busy} onClick={() => act('edit', { changes })}>Save changes</button>
              <button type="button" className={styles.buttonGhost} onClick={() => { setEditing(false); setChanges({}); }}>Cancel</button>
            </div>
          </div>
        )}

        {clash && booking.status !== 'Approved' && (
          <p className={styles.info}>This slot is already approved for “{clash.eventTitle}” ({clash.reference}). It cannot be approved unless that booking changes.</p>
        )}

        {!editing && (booking.status === 'Pending' || isSuper) && (
          <div className={styles.panel} style={{ marginTop: 16 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>{booking.status === 'Pending' ? 'Is this slot free? Approve or reject' : 'Change decision'}</h3>
            <label className={styles.field}>
              Note to the member (optional)
              <textarea className={styles.input} style={{ minHeight: 60 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please contact the office to collect the keys." />
            </label>
            <div className={styles.row} style={{ marginTop: 12 }}>
              {booking.status !== 'Approved' && <button type="button" className={styles.button} disabled={busy || Boolean(clash)} onClick={() => act('approve')}>Approve</button>}
              {booking.status !== 'Rejected' && <button type="button" className={styles.buttonDanger} disabled={busy} onClick={() => act('reject')}>{booking.status === 'Approved' ? 'Cancel booking' : 'Reject'}</button>}
              {isSuper && <button type="button" className={styles.buttonGhost} onClick={() => setEditing(true)}>Edit details</button>}
            </div>
          </div>
        )}

        {!editing && booking.status === 'Approved' && (
          <div className={styles.panel} style={{ marginTop: 16 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>Record Hadiya payment</h3>
            <p className={styles.muted} style={{ marginTop: 0 }}>Balance due: <strong>{money(balance)}</strong></p>
            <div className={styles.formGrid}>
              <label className={styles.field}>Amount (₹)<input className={styles.input} type="number" min={1} value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} /></label>
              <label className={styles.field}>Method<select className={styles.input} value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
              <label className={styles.field}>Receipt / UPI ref<input className={styles.input} value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} /></label>
            </div>
            <button type="button" className={styles.buttonGold} style={{ marginTop: 12 }} disabled={busy || !payment.amount} onClick={() => act('payment', { payment })}>Record payment</button>
            {transactions.length > 0 && (
              <ul className={styles.muted} style={{ margin: '12px 0 0', paddingLeft: 18 }}>
                {transactions.map((t) => <li key={t.id}>{money(t.amount)} · {t.method}{t.reference ? ` (${t.reference})` : ''} · {t.receivedBy} · {timeAgo(t.createdAt)}</li>)}
              </ul>
            )}
          </div>
        )}

        {error && <p className={styles.error} role="alert" style={{ marginTop: 12 }}>{error}</p>}
        {message && <p className={styles.success} role="status" style={{ marginTop: 12 }}>{message}</p>}
      </section>
    </div>
  );
}
