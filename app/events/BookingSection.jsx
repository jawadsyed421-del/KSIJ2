
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { EVENT_TYPES, RATES, TIME_SLOTS, calculateEstimate, formatDate, isAcAllowed, money } from '../../lib/venues';
import { api } from '../../lib/client';
import { PHONE_PATTERN } from '../../lib/validation';

function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function BookingSection({ bookingRequest, user, onBooked }) {
  const [venue, setVenue] = useState('Aaram Baug');
  const [facility, setFacility] = useState('Gents - Masjid & Shahen');
  const [service, setService] = useState('Food Packet');
  const [ac, setAc] = useState(false);
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [extraHours, setExtraHours] = useState(0);
  const [memberConfirmed, setMemberConfirmed] = useState(false);
  const [eventType, setEventType] = useState('Majlis');
  const [eventTitle, setEventTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hostName, setHostName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [expectedGuests, setExpectedGuests] = useState('');
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submissionMessage, setSubmissionMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [tourZoom, setTourZoom] = useState(1);

  const panoramaDragRef = useRef(null);

  const facilities = Object.keys(RATES[venue]);
  const services = Object.keys(RATES[venue][facility]);
  const isJannatul = venue === 'Jannatul Hussain';
  const isLadiesHall = facility === 'Gents & Ladies Hall' && isJannatul;
  const acAllowed = isAcAllowed(venue, facility);

  const { base, cleaning, total } = calculateEstimate({
    venue,
    facility,
    arrangement: service,
    airConditioning: ac,
    extraHours,
  });

  // Prefill contact details from the signed-in account.
  useEffect(() => {
    if (!user) return;
    setHostName((current) => current || user.name);
    setContactPhone((current) => current || user.phone);
  }, [user]);

  const loadAvailability = useCallback(async () => {
    if (!date) {
      setAvailability(null);
      return;
    }
    setAvailabilityError('');
    try {
      const data = await api(`/api/availability?venue=${encodeURIComponent(venue)}&date=${date}`);
      setAvailability(data.slots);
    } catch (error) {
      setAvailability(null);
      setAvailabilityError(error.message);
    }
  }, [venue, date]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  // If the chosen slot gets booked by someone else, clear it.
  useEffect(() => {
    if (slot && availability?.find((item) => item.id === slot)?.status === 'booked') setSlot('');
  }, [availability, slot]);

  function changeVenue(value) {
    setVenue(value);
    setFacility(Object.keys(RATES[value])[0]);
    setService('Food Packet');
    setAc(false);
    setSlot('');
    setExtraHours(0);
  }

  useEffect(() => {
    const requestedVenue = bookingRequest?.venue;
    if (requestedVenue && RATES[requestedVenue]) changeVenue(requestedVenue);
  }, [bookingRequest]);

  function changeFacility(value) {
    setFacility(value);
    setService('Food Packet');
    setAc(false);
    setExtraHours(0);
  }

  async function submitBooking(event) {
    event.preventDefault();
    setSubmissionMessage('');
    if (!user) {
      setSubmissionMessage('Please sign in or register to submit your request.');
      return;
    }

    setSubmitting(true);
    try {
      const { booking } = await api('/api/bookings', {
        method: 'POST',
        body: {
          venue,
          facility,
          arrangement: service,
          airConditioning: ac && acAllowed,
          extraHours,
          date,
          slotId: slot,
          eventType,
          eventTitle,
          description,
          hostName,
          contactPhone,
          expectedGuests,
        },
      });
      setSubmitted(true);
      setSubmissionMessage(
        `Request ${booking.reference} sent to the ${booking.venue} venue manager. You will be notified on your dashboard once it is approved.`
      );
      onBooked?.();
      loadAvailability();
    } catch (error) {
      setSubmissionMessage(error.message);
      if (error.status === 409) loadAvailability();
    } finally {
      setSubmitting(false);
    }
  }

  function startAnother() {
    setSubmitted(false);
    setSubmissionMessage('');
    setSlot('');
    setEventTitle('');
    setDescription('');
  }

  // Desktop mouse drag controls
  function handlePanStart(e) {
    if (e.pointerType !== 'mouse') return;

    panoramaDragRef.current = {
      startX: e.clientX,
      scrollLeft: e.currentTarget.scrollLeft,
      pointerId: e.pointerId,
    };

    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.style.cursor = 'grabbing';
  }

  function handlePanMove(e) {
    const drag = panoramaDragRef.current;

    if (!drag || drag.pointerId !== e.pointerId) return;

    e.currentTarget.scrollLeft =
      drag.scrollLeft - (e.clientX - drag.startX);
  }

  function handlePanEnd(e) {
    panoramaDragRef.current = null;

    if (e.currentTarget) {
      e.currentTarget.style.cursor = 'grab';
    }
  }

  const tourButtonStyle = {
    border: '1px solid #98752e',
    borderRadius: 8,
    padding: '9px 16px',
    background: '#173b2a',
    color: '#fffdf8',
    fontSize: 15,
    fontWeight: 700,
    cursor: 'pointer',
    minWidth: 42,
  };

  return (
    <section
      id="venue-booking"
      style={{
        marginTop: 56,
        padding: '32px 0',
        borderTop: '1px solid #d8d0bf',
      }}
    >
      <div style={{ maxWidth: 850, margin: '0 auto' }}>
        <p
          style={{
            color: '#98752e',
            letterSpacing: 2,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          VENUE RESERVATIONS
        </p>

        <h2
          style={{
            fontFamily: 'Fraunces, Georgia, serif',
            fontSize: 'clamp(30px, 5vw, 44px)',
            margin: '8px 0',
          }}
        >
          Book a Venue
        </h2>

        <p style={{ color: '#62665e', marginBottom: 28 }}>
          Select your venue and requirements to calculate the Hadiya.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))',
            gap: 18,
          }}
        >
          <label style={fieldStyle}>
            Venue

            <select
              style={controlStyle}
              value={venue}
              onChange={(e) => changeVenue(e.target.value)}
            >
              <option>Aaram Baug</option>
              <option>Jannatul Hussain</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setTourZoom(1);
                setShowTour(true);
              }}
              style={{
                ...buttonStyle,
                marginTop: 4,
                padding: 11,
                background: '#98752e',
              }}
            >
              View Venue Panorama
            </button>
          </label>

          <label style={fieldStyle}>
            Facility

            <select
              style={controlStyle}
              value={facility}
              onChange={(e) => changeFacility(e.target.value)}
            >
              {facilities.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>

          <label style={fieldStyle}>
            Niyaz arrangement

            <select
              style={controlStyle}
              value={service}
              onChange={(e) => setService(e.target.value)}
            >
              {services.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>

          <label style={fieldStyle}>
            Air conditioning

            <select
              style={controlStyle}
              value={ac ? 'yes' : 'no'}
              onChange={(e) => {
                const enabled = e.target.value === 'yes';
                setAc(enabled);
                if (!enabled) setExtraHours(0);
              }}
              disabled={!acAllowed}
            >
              <option value="no">Without AC</option>
              <option value="yes" disabled={!acAllowed}>
                With AC
              </option>
            </select>

            {isLadiesHall && (
              <small style={{ color: '#8b5b28' }}>
                Ladies Hall is non-air-conditioned.
              </small>
            )}
          </label>

          <label style={fieldStyle}>
            Event date

            <input
              style={controlStyle}
              type="date"
              min={localToday()}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSlot('');
              }}
            />
          </label>
        </div>

        <div style={{ marginTop: 22 }}>
          <p style={{ fontSize: 14, fontWeight: 650, color: '#26352b', margin: '0 0 10px' }}>
            Time slot <span style={{ fontWeight: 400, color: '#62665e' }}>(each slot is 2 hours)</span>
          </p>
          {!date ? (
            <p style={{ fontSize: 13, color: '#62665e', margin: 0 }}>Choose a date to see which slots are free.</p>
          ) : availabilityError ? (
            <p role="alert" style={{ fontSize: 13, color: '#a33e35', margin: 0 }}>{availabilityError}</p>
          ) : !availability ? (
            <p role="status" style={{ fontSize: 13, color: '#62665e', margin: 0 }}>Checking availability…</p>
          ) : (
            <div role="radiogroup" aria-label="Time slot" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 10 }}>
              {availability.map((item) => {
                const booked = item.status === 'booked';
                const selected = slot === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={booked}
                    onClick={() => setSlot(item.id)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: selected ? '2px solid #173b2a' : '1px solid #c9c0ad',
                      background: booked ? '#efe9dc' : selected ? '#e3efe6' : '#fffdf8',
                      color: booked ? '#9a9486' : '#17251c',
                      textAlign: 'left',
                      cursor: booked ? 'not-allowed' : 'pointer',
                      font: 'inherit',
                    }}
                  >
                    <span style={{ display: 'block', fontWeight: 700, fontSize: 14, textDecoration: booked ? 'line-through' : 'none' }}>{item.label}</span>
                    <span style={{ fontSize: 12, color: booked ? '#a33e35' : item.status === 'requested' ? '#8a5b12' : '#267243' }}>
                      {booked ? 'Already booked' : item.status === 'requested' ? 'Requested by others · pending' : 'Available'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {date && availability && availability.every((item) => item.status === 'booked') && (
            <p style={{ fontSize: 13, color: '#a33e35' }}>All slots on {formatDate(date)} are booked at {venue}. Please choose another date.</p>
          )}
        </div>

        <div
          style={{
            marginTop: 24,
            padding: 22,
            borderRadius: 14,
            background: '#ebe6d9',
            color: '#15251b',
          }}
        >
          <h3
            style={{
              fontFamily: 'Fraunces, Georgia, serif',
              fontSize: 24,
              margin: '0 0 16px',
            }}
          >
            Hadiya Estimate
          </h3>

          <PriceLine label="Base Hadiya" amount={base} />

          {cleaning > 0 && (
            <PriceLine label="Additional cleaning" amount={cleaning} />
          )}

          {venue === 'Aaram Baug' && ac && (
            <label style={{ ...fieldStyle, marginTop: 16 }}>
              Additional AC hour

              <select
                style={controlStyle}
                value={extraHours}
                onChange={(e) => setExtraHours(Number(e.target.value))}
              >
                <option value={0}>No extension</option>
                <option value={1}>1 hour - &#8377;500</option>
              </select>

              <small>
                AC beyond the booked slot, subject to venue manager approval.
              </small>
            </label>
          )}

          {venue === 'Jannatul Hussain' && ac && (
            <p style={{ fontSize: 13, color: '#62665e' }}>
              AC beyond 2.5 hours: &#8377;500 per additional hour. Final amount will
              be confirmed by the Jamaat Office.
            </p>
          )}

          <div
            style={{
              borderTop: '1px solid #c9c0ad',
              marginTop: 16,
              paddingTop: 14,
              display: 'flex',
              justifyContent: 'space-between',
              fontWeight: 800,
              fontSize: 20,
            }}
          >
            <span>Estimated total</span>
            <span>{money(total)}</span>
          </div>

          <small
            style={{
              display: 'block',
              marginTop: 10,
              color: '#62665e',
            }}
          >
            Final Hadiya and any applicable additional charges are subject to
            Jamaat Office confirmation.
          </small>
        </div>

        <form
          onSubmit={submitBooking}
          style={{
            marginTop: 22,
            padding: 20,
            border: '1px solid #d8d0bf',
            borderRadius: 14,
          }}
        >
          <h3 style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 22, margin: '0 0 6px' }}>About your event</h3>
          {user ? (
            <p style={{ fontSize: 13, color: '#62665e', margin: '0 0 18px' }}>
              Requesting as <strong>{user.name}</strong> ({user.email}). Updates will appear on <Link href="/dashboard">your dashboard</Link>.
            </p>
          ) : (
            <p style={{ fontSize: 14, margin: '0 0 18px', padding: 12, borderRadius: 8, background: '#fbf6ea', color: '#6d5420' }}>
              Please <Link href="/account?next=/events%23venue-booking">sign in</Link> or{' '}
              <Link href="/account?mode=register&next=/events%23venue-booking">create an account</Link> to submit a booking request,
              so we can notify you when it is approved.
            </p>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))',
              gap: 16,
              marginBottom: 16,
            }}
          >
            <label style={fieldStyle}>
              Type of event
              <select style={controlStyle} value={eventType} onChange={(e) => setEventType(e.target.value)}>
                {EVENT_TYPES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>

            <label style={fieldStyle}>
              Event title
              <input
                style={controlStyle}
                type="text"
                required
                minLength={3}
                maxLength={120}
                placeholder="e.g. Majlis-e-Aza in memory of …"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
              />
            </label>

            <label style={fieldStyle}>
              Host / organiser name
              <input
                style={controlStyle}
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
              />
            </label>

            <label style={fieldStyle}>
              Contact phone
              <input
                style={controlStyle}
                type="tel"
                autoComplete="tel"
                required
                maxLength={20}
                pattern={PHONE_PATTERN}
                title="Enter at least 7 digits. Spaces and common phone punctuation are allowed."
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </label>

            <label style={fieldStyle}>
              Expected guests (optional)
              <input
                style={controlStyle}
                type="number"
                min={1}
                max={5000}
                value={expectedGuests}
                onChange={(e) => setExpectedGuests(e.target.value)}
              />
            </label>
          </div>

          <label style={{ ...fieldStyle, marginBottom: 16 }}>
            What is the event about? (optional)
            <textarea
              style={{ ...controlStyle, minHeight: 80, resize: 'vertical' }}
              maxLength={1000}
              placeholder="Speaker / Zakir, programme, any special arrangements…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          <div style={{ padding: 12, borderRadius: 8, background: '#f3efe4', fontSize: 14, marginBottom: 16 }}>
            {date && slot ? (
              <>Requesting <strong>{venue}</strong> · {facility} on <strong>{formatDate(date)}</strong>,{' '}
                <strong>{TIME_SLOTS.find((item) => item.id === slot)?.label}</strong>. Hadiya: <strong>{money(total)}</strong> (payable to the venue manager after approval).</>
            ) : (
              <>Choose a date and a free time slot above to continue.</>
            )}
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              fontSize: 14,
              lineHeight: 1.6,
            }}
          >
            <input
              type="checkbox"
              checked={memberConfirmed}
              onChange={(e) => setMemberConfirmed(e.target.checked)}
              style={{ marginTop: 4 }}
            />

            I confirm that I am a KSI Jamaat member and have read the venue
            booking terms and conditions.
          </label>

          <p
            style={{
              fontSize: 13,
              color: '#62665e',
              margin: '14px 0 0',
            }}
          >
            {isJannatul
              ? 'Jannatul Hussain requests are reviewed by the KSIJ office.'
              : 'Aaram Baug requests are reviewed by the Aaram Baug venue manager. Evening bookings are subject to Maghribain Namaz timing.'}{' '}
            Mayyat bookings receive priority at both venues.
          </p>

          {submitted ? (
            <button type="button" onClick={startAnother} style={{ ...buttonStyle, background: '#98752e', cursor: 'pointer' }}>
              Request another slot
            </button>
          ) : (
            <button
              type="submit"
              disabled={!user || !memberConfirmed || !date || !slot || submitting}
              style={{
                ...buttonStyle,
                opacity: !user || !memberConfirmed || !date || !slot || submitting ? 0.5 : 1,
                cursor: !user || !memberConfirmed || !date || !slot || submitting ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? 'Submitting request…' : 'Submit booking request'}
            </button>
          )}

          {submissionMessage && (
            <p role={submitted ? 'status' : 'alert'} style={{ color: submitted ? '#267243' : '#a33e35', fontSize: 14 }}>
              {submissionMessage}{' '}
              {submitted && <Link href="/dashboard">Go to my dashboard &#8594;</Link>}
            </p>
          )}

          <small style={{ display: 'block', marginTop: 9, color: '#777' }}>
            This is a request, not a confirmed reservation. The venue manager will approve or reject it;
            once approved, pay the Hadiya to the venue manager.
          </small>
        </form>
      </div>

      {showTour && (
        <div
          onClick={() => setShowTour(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(10, 20, 14, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${venue} venue panorama`}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 900,
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#fffdf8',
              borderRadius: 18,
              padding: 22,
              color: '#173b2a',
              boxShadow: '0 20px 70px rgba(0,0,0,.3)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <p
                  style={{
                    color: '#98752e',
                    fontSize: 11,
                    letterSpacing: 2,
                    fontWeight: 700,
                    margin: 0,
                  }}
                >
                  VIRTUAL VENUE TOUR
                </p>

                <h2
                  style={{
                    fontFamily: 'Fraunces, Georgia, serif',
                    fontSize: 28,
                    margin: '6px 0',
                  }}
                >
                  {venue}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowTour(false)}
                aria-label="Close tour"
                style={{
                  border: '1px solid #d8d0bf',
                  background: '#fff',
                  borderRadius: 8,
                  padding: '9px 14px',
                  cursor: 'pointer',
                }}
              >
                X Close
              </button>
            </div>

            {venue === 'Aaram Baug' ? (
              <div style={{ marginTop: 18 }}>
                <div
                  role="region"
                  aria-label="Aaram Baug panoramic venue photograph"
                  tabIndex={0}
                  onPointerDown={handlePanStart}
                  onPointerMove={handlePanMove}
                  onPointerUp={handlePanEnd}
                  onPointerCancel={handlePanEnd}
                  style={{
                    width: '100%',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    borderRadius: 12,
                    background: '#10251b',
                    cursor: 'grab',
                    touchAction: 'pan-x',
                    userSelect: 'none',
                  }}
                >
                  <img
                    src="/images/aaram-baug-panorama.jpeg"
                    alt="Panoramic view of Aaram Baug Masjid"
                    draggable="false"
                    style={{
                      display: 'block',
                      height: `${320 * tourZoom}px`,
                      width: 'auto',
                      maxWidth: 'none',
                      objectFit: 'contain',
                      transition: 'height 180ms ease',
                      pointerEvents: 'none',
                    }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    marginTop: 16,
                  }}
                >
                  <button
                    type="button"
                    aria-label="Zoom out"
                    disabled={tourZoom <= 0.75}
                    onClick={() =>
                      setTourZoom((z) =>
                        Math.max(0.75, +(z - 0.25).toFixed(2))
                      )
                    }
                    style={{
                      ...tourButtonStyle,
                      opacity: tourZoom <= 0.75 ? 0.45 : 1,
                    }}
                  >
                    -
                  </button>

                  <span
                    style={{
                      minWidth: 60,
                      textAlign: 'center',
                      fontWeight: 700,
                      color: '#173b2a',
                    }}
                  >
                    {Math.round(tourZoom * 100)}%
                  </span>

                  <button
                    type="button"
                    aria-label="Zoom in"
                    disabled={tourZoom >= 2}
                    onClick={() =>
                      setTourZoom((z) =>
                        Math.min(2, +(z + 0.25).toFixed(2))
                      )
                    }
                    style={{
                      ...tourButtonStyle,
                      opacity: tourZoom >= 2 ? 0.45 : 1,
                    }}
                  >
                    +
                  </button>

                  <button
                    type="button"
                    onClick={() => setTourZoom(1)}
                    style={{
                      ...tourButtonStyle,
                      background: '#98752e',
                    }}
                  >
                    Reset View
                  </button>
                </div>

                <p
                  style={{
                    textAlign: 'center',
                    color: '#62665e',
                    fontSize: 13,
                    lineHeight: 1.6,
                    marginTop: 12,
                  }}
                >
                  Desktop: click and drag to explore. Mobile: swipe horizontally.
                  Use + and - to zoom.
                  <br />
                  This is a panoramic photograph, not a full 360-degree capture.
                </p>
              </div>
            ) : (
              <div
                style={{
                  marginTop: 18,
                  minHeight: 300,
                  borderRadius: 12,
                  background: '#e9e4d7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: 24,
                }}
              >
                <div>
                  <h3 style={{ fontFamily: 'Fraunces, Georgia, serif' }}>
                    Panorama Coming Soon
                  </h3>

                  <p>
                    Jannatul Hussain venue photography will be added soon.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function PriceLine({ label, amount }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 12,
        padding: '5px 0',
        fontSize: 14,
      }}
    >
      <span>{label}</span>
      <strong>{money(amount)}</strong>
    </div>
  );
}

const fieldStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  fontSize: 14,
  fontWeight: 650,
  color: '#26352b',
};

const controlStyle = {
  width: '100%',
  minHeight: 44,
  border: '1px solid #c9c0ad',
  borderRadius: 8,
  padding: '10px 12px',
  background: '#fffdf8',
  color: '#17251c',
  font: 'inherit',
};

const buttonStyle = {
  marginTop: 18,
  width: '100%',
  border: 0,
  borderRadius: 8,
  padding: 14,
  background: '#173b2a',
  color: '#fff',
  fontWeight: 700,
};
