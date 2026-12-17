
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import styles from './events.module.css';
import BookingSection from './BookingSection';
import { EVENT_TYPES } from '../../lib/venues';

const VENUES = [
  {
    name: 'Aaram Baug',
    address: '52, Mount Road, Byculla East, Rambhau Bhogle Marg, Mumbai - 400010',
    mapQuery: '52 Mount Road, Byculla East, Mumbai 400010',
    image: 'aaram-baug-signboard.png',
  },
  {
    name: 'Jannatul Hussain',
    address: 'Vista Valley, Daulat Nagar, Near New Sunni Kabrastan, Moulana Azad Road, Kausa, Mumbra, Thane, Maharashtra - 400612',
    mapQuery: 'Vista Valley, Daulat Nagar, Near New Sunni Kabrastan, Moulana Azad Road, Kausa, Mumbra, Thane, Maharashtra 400612',
    image: 'jannatul-hussain.jpeg',
  },
];

export default function EventsClient() {
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState('');
  const [search, setSearch] = useState('');
  const [venue, setVenue] = useState('All');
  const [category, setCategory] = useState('All');
  const [activeVenue, setActiveVenue] = useState(null);
  const [bookingRequest, setBookingRequest] = useState(null);
  const [user, setUser] = useState(null);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        setUser(result.user || null);
        setUnread(result.unread || 0);
      })
      .catch(() => {});
  }, []);

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    setEventsError('');

    try {
      const response = await fetch('/api/events', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not load upcoming events.');
      }

      setEvents(result.events);
    } catch (error) {
      setEventsError(
        error instanceof Error ? error.message : 'Could not load upcoming events.'
      );
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
    const intervalId = window.setInterval(loadEvents, 30000);
    return () => window.clearInterval(intervalId);
  }, [loadEvents]);

  const filteredEvents = useMemo(() => events.filter((event) => {
    const query = search.toLowerCase();
    const matchesSearch =
      event.title.toLowerCase().includes(query) ||
      event.venue.toLowerCase().includes(query) ||
      (event.host || '').toLowerCase().includes(query);
    const matchesVenue = venue === 'All' || event.venue === venue;
    const matchesCategory = category === 'All' || event.category === category;

    return matchesSearch && matchesVenue && matchesCategory;
  }), [events, search, venue, category]);

  return (
    <main className={styles.page}>
      <nav className={styles.accountBar} aria-label="Account">
        <Link href="/" className={styles.accountBrand}>KSIJ Mumbai</Link>
        <div className={styles.accountLinks}>
          {user ? (
            <Link href="/dashboard" className={styles.accountButton}>
              My bookings{unread > 0 ? ` (${unread} new)` : ''}
            </Link>
          ) : (
            <>
              <Link href="/account?next=/events" className={styles.accountLink}>Sign in</Link>
              <Link href="/account?mode=register&next=/events" className={styles.accountButton}>Register</Link>
            </>
          )}
        </div>
      </nav>

      <section className={styles.hero}>
        <p className={styles.eyebrow}>KSIJ MUMBAI</p>
        <h1>Community Events</h1>
        <p>Gather together. Celebrate faith. Strengthen our community.</p>
        <div className={styles.heroActions}>
          <a href="#upcoming-events" className={styles.heroButton}>See upcoming events</a>
          <a href="#venue-booking" className={styles.heroButtonGhost}>Book a venue</a>
        </div>
      </section>

      <section className={styles.content}>
        <section className={styles.venuesSection}>
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}>OUR LOCATIONS</p>
            <h2>Our Venues</h2>
            <p>Explore our community venues and their locations.</p>
          </div>

          <div className={styles.venueGrid}>
            {VENUES.map((item) => (
              <button
                type="button"
                className={styles.venueCard}
                key={item.name}
                onClick={() => setActiveVenue(item)}
                style={{
                  backgroundImage: `
                    linear-gradient(
                      rgba(8, 30, 19, 0.55),
                      rgba(8, 30, 19, 0.78)
                    ),
                    url('/images/${item.image}')
                  `,
                }}
              >
                <span className={styles.venueLabel}>KSIJ VENUE</span>
                <span className={styles.venueName}>{item.name}</span>
                <span className={styles.venueAction}>
                  View address &amp; map &#8599;
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className={styles.eventsHeading} id="upcoming-events">
          <p className={styles.eyebrow}>WHAT'S HAPPENING</p>
          <h2>Upcoming Events</h2>
          <p>Approved events at KSIJ venues – where and when they are happening.</p>
        </div>

        <div className={styles.filters}>
          <input
            type="search"
            placeholder="Search events..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={venue}
            onChange={(event) => setVenue(event.target.value)}
          >
            <option value="All">All Venues</option>
            {VENUES.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="All">All Categories</option>
            {EVENT_TYPES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.eventGrid}>
          {eventsLoading && events.length === 0 ? (
            <div className={styles.empty} role="status">
              <p>Loading upcoming events…</p>
            </div>
          ) : eventsError ? (
            <div className={styles.empty} role="alert">
              <h2>Events couldn’t be loaded</h2>
              <p>{eventsError}</p>
              <button type="button" className={styles.retryButton} onClick={loadEvents}>
                Try again
              </button>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className={styles.empty}>
              <h2>{events.length === 0 ? 'Events coming soon' : 'No matching events'}</h2>
              <p>
                {events.length === 0
                  ? 'Approved upcoming venue bookings will appear here.'
                  : 'Try changing your search or filters.'}
              </p>
            </div>
          ) : (
            filteredEvents.map((event) => (
              <article className={styles.eventCard} key={event.id}>
                <p className={styles.eventCategory}>{event.category}</p>
                <h2>{event.title}</h2>
                <p className={styles.eventWhen}>{event.date}<br />{event.time}</p>
                <p className={styles.eventWhere}>{event.venue} · {event.facility}</p>
                {event.host && <p className={styles.eventHost}>Hosted by {event.host}</p>}
                {event.description && <p className={styles.eventDescription}>{event.description}</p>}
              </article>
            ))
          )}
        </div>
      </section>

      <BookingSection bookingRequest={bookingRequest} user={user} onBooked={loadEvents} />

      {activeVenue && (
        <div
          className={styles.modalOverlay}
          onClick={() => setActiveVenue(null)}
        >
          <section
            className={styles.venueModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="venue-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className={styles.modalClose}
              onClick={() => setActiveVenue(null)}
              aria-label="Close venue details"
            >
              X
            </button>

            <p className={styles.eyebrow}>KSIJ VENUE</p>

            <h2 id="venue-modal-title">{activeVenue.name}</h2>

            <p className={styles.addressLabel}>FULL ADDRESS</p>

            <p className={styles.venueAddress}>
              {activeVenue.address}
            </p>

            {activeVenue.mapQuery ? (
              <iframe
                className={styles.mapFrame}
                title={`${activeVenue.name} map`}
                src={`https://www.google.com/maps?q=${encodeURIComponent(activeVenue.mapQuery)}&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div className={styles.mapPending}>
                Map preview will appear once the exact location is confirmed.
              </div>
            )}

            {activeVenue.mapQuery && (
              <div className={styles.venueActions}>
              <a
                className={styles.directionsLink}
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeVenue.mapQuery)}`}
                target="_blank"
                rel="noreferrer"
              >
                Get Directions &#8599;
              </a>
              <button
                type="button"
                className={styles.directionsLink}
                onClick={() => {
                  setBookingRequest({ venue: activeVenue.name, requestId: Date.now() });
                  setActiveVenue(null);
                  document.getElementById('venue-booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                Book This Venue
              </button>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
