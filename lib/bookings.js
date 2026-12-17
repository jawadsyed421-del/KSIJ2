// Booking rules shared by the API routes.

import { HttpError, newId, notify, nowIso } from './db';
import { isCalendarDate, isPhoneNumber } from './validation';
import {
  EVENT_TYPES,
  RATES,
  calculateEstimate,
  formatDate,
  isAcAllowed,
  money,
  slotById,
} from './venues';

export function todayIso() {
  // Local server date; venues are all in Mumbai.
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

const clean = (value, max) => String(value ?? '').trim().slice(0, max);

// A slot is taken once a booking for it is approved. Pending requests do not
// block the slot, but the venue manager sees the clash before approving.
export function slotTaken(db, { venue, date, slotId }, ignoreId = null) {
  return db.bookings.find(
    (booking) =>
      booking.id !== ignoreId &&
      booking.venue === venue &&
      booking.date === date &&
      booking.slotId === slotId &&
      booking.status === 'Approved'
  ) || null;
}

export function availabilityFor(db, venue, date) {
  return db.bookings
    .filter((booking) => booking.venue === venue && booking.date === date && ['Approved', 'Pending'].includes(booking.status))
    .reduce((map, booking) => {
      const current = map[booking.slotId];
      if (booking.status === 'Approved') map[booking.slotId] = 'booked';
      else if (current !== 'booked') map[booking.slotId] = 'requested';
      return map;
    }, {});
}

export function validateBookingInput(input) {
  const venue = clean(input.venue, 60);
  const facility = clean(input.facility, 60);
  const arrangement = clean(input.arrangement, 60);
  const eventType = clean(input.eventType, 40);
  const eventTitle = clean(input.eventTitle, 120);
  const description = clean(input.description, 1000);
  const hostName = clean(input.hostName, 120);
  const contactPhone = typeof input.contactPhone === 'string' ? input.contactPhone.trim() : '';
  const date = input.date;
  const slot = slotById(clean(input.slotId, 10));
  const expectedGuests = Number.parseInt(input.expectedGuests, 10);

  if (!Object.hasOwn(RATES, venue)) throw new HttpError(400, 'Please choose a valid venue.');
  if (!Object.hasOwn(RATES[venue], facility)) throw new HttpError(400, 'Please choose a valid facility.');
  if (!Object.hasOwn(RATES[venue][facility], arrangement)) throw new HttpError(400, 'Please choose a valid Niyaz arrangement.');
  if (!EVENT_TYPES.includes(eventType)) throw new HttpError(400, 'Please choose the type of event.');
  if (eventTitle.length < 3) throw new HttpError(400, 'Please give your event a title (at least 3 characters).');
  if (hostName.length < 2) throw new HttpError(400, 'Please enter the host / organiser name.');
  if (!isPhoneNumber(contactPhone)) throw new HttpError(400, 'Please enter a valid contact phone number with at least 7 digits.');
  if (!isCalendarDate(date)) throw new HttpError(400, 'Please choose a valid date.');
  if (date < todayIso()) throw new HttpError(400, 'The event date cannot be in the past.');
  if (!slot) throw new HttpError(400, 'Please choose a 2-hour time slot.');

  const airConditioning = Boolean(input.airConditioning) && isAcAllowed(venue, facility);
  const extraHours = venue === 'Aaram Baug' && airConditioning && Number(input.extraHours) === 1 ? 1 : 0;
  const estimate = calculateEstimate({ venue, facility, arrangement, airConditioning, extraHours });

  return {
    venue,
    facility,
    arrangement,
    eventType,
    eventTitle,
    description,
    hostName,
    contactPhone,
    expectedGuests: Number.isFinite(expectedGuests) && expectedGuests > 0 ? Math.min(expectedGuests, 5000) : null,
    date,
    slotId: slot.id,
    startTime: slot.start,
    endTime: slot.end,
    slotLabel: slot.label,
    airConditioning,
    extraHours,
    estimatedAmount: estimate.total,
  };
}

export function createBooking(db, user, details) {
  const taken = slotTaken(db, details);
  if (taken) {
    throw new HttpError(409, `${details.slotLabel} on ${formatDate(details.date)} is already booked at ${details.venue}. Please choose another slot.`);
  }
  const duplicate = db.bookings.find(
    (booking) =>
      booking.userId === user.id &&
      booking.venue === details.venue &&
      booking.date === details.date &&
      booking.slotId === details.slotId &&
      booking.status === 'Pending'
  );
  if (duplicate) throw new HttpError(409, 'You already have a pending request for this slot.');

  const booking = {
    id: newId(),
    reference: `KSIJ-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    userId: user.id,
    applicantName: user.name,
    applicantEmail: user.email,
    ...details,
    status: 'Pending',
    adminNote: '',
    decidedBy: null,
    decidedAt: null,
    paymentStatus: 'Unpaid',
    amountPaid: 0,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  db.bookings.unshift(booking);

  const summary = `${booking.eventType} "${booking.eventTitle}" by ${booking.hostName} on ${formatDate(booking.date)}, ${booking.slotLabel}.`;
  notify(db, {
    audience: 'venue',
    venue: booking.venue,
    bookingId: booking.id,
    title: `New ${booking.eventType} request · ${booking.venue}`,
    message: `${summary} Is this slot free? Please approve or reject.`,
  });
  notify(db, {
    audience: 'super',
    bookingId: booking.id,
    title: `New request at ${booking.venue}`,
    message: summary,
  });
  notify(db, {
    audience: 'user',
    userId: user.id,
    bookingId: booking.id,
    title: 'Request received',
    message: `Your request for ${booking.eventTitle} at ${booking.venue} has been sent to the venue manager for approval.`,
  });
  return booking;
}

export function decideBooking(db, admin, booking, decision, note) {
  if (booking.status === decision) throw new HttpError(409, `This request is already ${decision.toLowerCase()}.`);
  // Venue managers decide pending requests; the main admin can also reverse a decision.
  if (booking.status !== 'Pending' && admin.role !== 'super') {
    throw new HttpError(409, 'Only pending requests can be approved or rejected. Contact the main admin to change a decision.');
  }
  if (decision === 'Approved') {
    if (booking.date < todayIso()) throw new HttpError(409, 'This request is for a past date and cannot be approved.');
    const taken = slotTaken(db, booking, booking.id);
    if (taken) {
      throw new HttpError(409, `This slot is already approved for "${taken.eventTitle}" (${taken.reference}). Reject this request or move it to another slot.`);
    }
  }

  booking.status = decision;
  booking.adminNote = clean(note, 500);
  booking.decidedBy = admin.displayName;
  booking.decidedAt = nowIso();
  booking.updatedAt = nowIso();

  if (decision === 'Approved') {
    notify(db, {
      audience: 'user',
      userId: booking.userId,
      bookingId: booking.id,
      title: 'Your event is approved',
      message: `"${booking.eventTitle}" at ${booking.venue} on ${formatDate(booking.date)}, ${booking.slotLabel} is registered. Please pay the Hadiya of ${money(booking.estimatedAmount)} to the ${booking.venue} venue manager to confirm.`,
    });

    // Other pending requests for the same slot can no longer be accepted.
    db.bookings
      .filter((other) => other.id !== booking.id && other.status === 'Pending' && other.venue === booking.venue && other.date === booking.date && other.slotId === booking.slotId)
      .forEach((other) => {
        other.status = 'Rejected';
        other.adminNote = 'This time slot was booked for another event.';
        other.decidedBy = 'System';
        other.decidedAt = nowIso();
        other.updatedAt = nowIso();
        notify(db, {
          audience: 'user',
          userId: other.userId,
          bookingId: other.id,
          title: 'Slot no longer available',
          message: `Sorry, ${other.slotLabel} on ${formatDate(other.date)} at ${other.venue} has been booked for another event. Please choose a different slot.`,
        });
      });
  } else {
    notify(db, {
      audience: 'user',
      userId: booking.userId,
      bookingId: booking.id,
      title: 'Your request was not approved',
      message: `"${booking.eventTitle}" at ${booking.venue} on ${formatDate(booking.date)} was not approved.${booking.adminNote ? ` Note from the venue manager: ${booking.adminNote}` : ''}`,
    });
  }

  if (admin.role !== 'super') {
    notify(db, {
      audience: 'super',
      bookingId: booking.id,
      title: `${decision} at ${booking.venue}`,
      message: `${admin.displayName} ${decision.toLowerCase()} "${booking.eventTitle}" (${booking.reference}).`,
    });
  }
  return booking;
}

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank transfer', 'Cheque'];

export function recordPayment(db, admin, booking, input) {
  if (booking.status !== 'Approved') throw new HttpError(409, 'Only approved bookings can receive a payment.');
  const amount = Number.parseInt(input.amount, 10);
  const method = clean(input.method, 30);
  const reference = clean(input.reference, 80);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) throw new HttpError(400, 'Enter the amount received in rupees.');
  if (!PAYMENT_METHODS.includes(method)) throw new HttpError(400, 'Choose how the payment was received.');

  const transaction = {
    id: newId(),
    bookingId: booking.id,
    bookingReference: booking.reference,
    venue: booking.venue,
    eventTitle: booking.eventTitle,
    payerName: booking.hostName || booking.applicantName,
    amount,
    method,
    reference,
    receivedBy: admin.displayName,
    createdAt: nowIso(),
  };
  db.transactions.unshift(transaction);

  booking.amountPaid = (booking.amountPaid || 0) + amount;
  booking.paymentStatus = booking.amountPaid >= booking.estimatedAmount ? 'Paid' : 'Partially paid';
  booking.updatedAt = nowIso();

  notify(db, {
    audience: 'user',
    userId: booking.userId,
    bookingId: booking.id,
    title: 'Payment received',
    message: `${money(amount)} received by ${admin.displayName} for "${booking.eventTitle}". ${booking.paymentStatus === 'Paid' ? 'Your booking is fully paid. JazakAllah.' : `Balance due: ${money(booking.estimatedAmount - booking.amountPaid)}.`}`,
  });
  if (admin.role !== 'super') {
    notify(db, {
      audience: 'super',
      bookingId: booking.id,
      title: `Payment at ${booking.venue}`,
      message: `${money(amount)} via ${method} for ${booking.reference} recorded by ${admin.displayName}.`,
    });
  }
  return transaction;
}

// Main admin can correct any booking detail. Re-validates the whole booking.
export function editBooking(db, admin, booking, changes) {
  const merged = { ...booking, ...changes };
  const details = validateBookingInput({ ...merged, date: merged.date });
  if (booking.status === 'Approved') {
    const taken = slotTaken(db, details, booking.id);
    if (taken) throw new HttpError(409, `That slot is already approved for "${taken.eventTitle}".`);
  }
  const amountOverride = changes.estimatedAmount !== undefined ? Number.parseInt(changes.estimatedAmount, 10) : null;
  Object.assign(booking, details, {
    estimatedAmount: Number.isFinite(amountOverride) && amountOverride >= 0 ? amountOverride : details.estimatedAmount,
    adminNote: changes.adminNote !== undefined ? clean(changes.adminNote, 500) : booking.adminNote,
    updatedAt: nowIso(),
  });
  if (booking.amountPaid > 0) {
    booking.paymentStatus = booking.amountPaid >= booking.estimatedAmount ? 'Paid' : 'Partially paid';
  }
  notify(db, {
    audience: 'user',
    userId: booking.userId,
    bookingId: booking.id,
    title: 'Booking details updated',
    message: `The Jamaat office updated "${booking.eventTitle}": ${booking.venue}, ${formatDate(booking.date)}, ${booking.slotLabel}, Hadiya ${money(booking.estimatedAmount)}.`,
  });
  return booking;
}

export function publicEvent(booking) {
  return {
    id: booking.id,
    category: booking.eventType,
    title: booking.eventTitle,
    description: booking.description,
    host: booking.hostName,
    venue: booking.venue,
    facility: booking.facility,
    dateIso: booking.date,
    date: formatDate(booking.date),
    time: booking.slotLabel,
  };
}
