"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./admin.module.css";

export default function AdminPage() {
  const [authStatus, setAuthStatus] = useState("checking");
  const [authMessage, setAuthMessage] = useState("");
  const [email, setEmail] = useState("ksij@gmail.com");
  const [password, setPassword] = useState("");
  const [bookings, setBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsMessage, setBookingsMessage] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [filter, setFilter] = useState("All");
  const [selectedBooking, setSelectedBooking] = useState(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/session", { cache: "no-store" }).then(async (response) => {
      if (!active) return;
      const result = await response.json();
      if (response.status === 503) {
        setAuthMessage(result.error);
        setAuthStatus("unconfigured");
      } else {
        setAuthStatus(response.ok && result.authenticated ? "authorized" : "signedOut");
      }
    }).catch(() => {
      if (!active) return;
      setAuthMessage("Could not check the admin session. Please try again.");
      setAuthStatus("signedOut");
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authStatus !== "authorized") return;

    let active = true;
    setBookingsLoading(true);
    setBookingsMessage("");

    fetch("/api/admin/bookings", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!active) return;
        if (!response.ok) {
          setBookingsMessage(result.error || "Could not load booking requests.");
          setBookings([]);
        } else {
          setBookings(result.bookings);
        }
        setBookingsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setBookingsMessage("Could not connect to load booking requests.");
        setBookingsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authStatus, refreshKey]);

  const counts = useMemo(() => ({
    total: bookings.length,
    pending: bookings.filter((booking) => booking.status === "Pending").length,
    approved: bookings.filter((booking) => booking.status === "Approved").length,
    rejected: bookings.filter((booking) => booking.status === "Rejected").length,
  }), [bookings]);

  const filteredBookings = bookings.filter(
    (booking) => filter === "All" || booking.status === filter
  );

  async function handleLogin(event) {
    event.preventDefault();
    setAuthMessage("");

    setAuthStatus("signingIn");
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result = await response.json();
      if (response.ok) {
        setPassword("");
        setAuthStatus("authorized");
        return;
      }

      setAuthMessage(result.error || "Sign-in failed.");
      setAuthStatus(response.status === 503 ? "unconfigured" : "signedOut");
    } catch (error) {
      setAuthMessage(
        error instanceof Error ? error.message : "Could not connect to sign in."
      );
      setAuthStatus("signedOut");
    }
  }

  async function handleSignOut() {
    try {
      const response = await fetch("/api/admin/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      setSelectedBooking(null);
      setAuthMessage("");
      setAuthStatus("signedOut");
    } catch {
      setBookingsMessage("Could not sign out. Please try again.");
    }
  }

  async function updateStatus(id, status) {
    setUpdatingId(id);
    setBookingsMessage("");
    try {
      const response = await fetch("/api/admin/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const result = await response.json();
      if (!response.ok) {
        setBookingsMessage(result.error || "Could not update booking status.");
      } else {
        setBookings((current) =>
          current.map((booking) => booking.id === id ? result.booking : booking)
        );
        setSelectedBooking(result.booking);
      }
    } catch (error) {
      setBookingsMessage(error instanceof Error ? error.message : "Could not update booking status.");
    } finally {
      setUpdatingId(null);
    }
  }

  if (authStatus !== "authorized") {
    return (
      <main className={styles.dashboard}>
        <section className={styles.loginPanel}>
          <p className={styles.eyebrow}>KSIJ MUMBAI · MANAGEMENT</p>
          <h1>Admin sign in</h1>
          <p className={styles.subtitle}>
            Sign in with an authorized Jamaat administrator account to view venue bookings.
          </p>

          {authStatus === "checking" || authStatus === "signingIn" ? (
            <p role="status">{authStatus === "checking" ? "Checking your session…" : "Signing in…"}</p>
          ) : authStatus === "unconfigured" ? (
            <p className={styles.errorMessage} role="alert">
              {authMessage || "Admin login is not configured on the server."}
            </p>
          ) : (
            <form className={styles.loginForm} onSubmit={handleLogin}>
              <label>
                Email
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              {authMessage && <p className={styles.errorMessage} role="alert">{authMessage}</p>}
              <button className={styles.approveButton} type="submit" disabled={authStatus === "signingIn"}>
                {authStatus === "signingIn" ? "Signing in…" : "Sign in"}
              </button>
            </form>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className={styles.dashboard}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>KSIJ MUMBAI · MANAGEMENT</p>
          <h1>Booking Administration</h1>
          <p className={styles.subtitle}>
            Review and manage venue booking requests.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.adminLabel}>ADMIN PANEL</span>
          <button className={styles.viewButton} type="button" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </header>

      {bookingsMessage && <p className={styles.errorMessage} role="alert">{bookingsMessage}</p>}

      <section className={styles.stats}>
        <article className={styles.statCard}>
          <span>Total Bookings</span>
          <strong>{counts.total.toString().padStart(2, "0")}</strong>
        </article>
        <article className={styles.statCard}>
          <span>Pending Review</span>
          <strong>{counts.pending.toString().padStart(2, "0")}</strong>
        </article>
        <article className={styles.statCard}>
          <span>Approved</span>
          <strong>{counts.approved.toString().padStart(2, "0")}</strong>
        </article>
        <article className={styles.statCard}>
          <span>Rejected</span>
          <strong>{counts.rejected.toString().padStart(2, "0")}</strong>
        </article>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>Booking Requests</h2>
            <p>Review the details and update request status.</p>
          </div>

          <div className={styles.panelTools}>
            <button
              className={styles.viewButton}
              type="button"
              onClick={() => setRefreshKey((current) => current + 1)}
              disabled={bookingsLoading}
            >
              Refresh
            </button>
            <select
              className={styles.filter}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              aria-label="Filter bookings by status"
            >
              <option value="All">All bookings</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Applicant</th>
                <th>Venue</th>
                <th>Date</th>
                <th>Estimated Amount</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookingsLoading && (
                <tr><td colSpan="7" className={styles.empty}>Loading booking requests…</td></tr>
              )}
              {filteredBookings.map((booking) => (
                <tr key={booking.id}>
                  <td className={styles.bookingId}>{booking.id.slice(0, 8)}</td>
                  <td>
                    <strong>{booking.applicant_name}</strong>
                    <small>{booking.applicant_email}</small>
                    <small>{booking.applicant_phone}</small>
                  </td>
                  <td>
                    <strong>{booking.venue}</strong>
                    <small>{booking.facility} · {booking.arrangement}</small>
                  </td>
                  <td>{new Date(`${booking.booking_date}T00:00:00`).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}</td>
                  <td>₹{booking.estimated_amount.toLocaleString("en-IN")}</td>
                  <td>
                    <span className={`${styles.status} ${styles[booking.status.toLowerCase()]}`}>
                      {booking.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className={styles.viewButton}
                      onClick={() => setSelectedBooking(booking)}
                    >
                      View details
                    </button>
                  </td>
                </tr>
              ))}

              {!bookingsLoading && filteredBookings.length === 0 && (
                <tr>
                  <td colSpan="7" className={styles.empty}>
                    {bookingsMessage ? "Bookings could not be loaded." : "No bookings found for this filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedBooking && (
        <div
          className={styles.overlay}
          onClick={() => setSelectedBooking(null)}
        >
          <section
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <p className={styles.eyebrow}>BOOKING DETAILS</p>
                <h2 id="booking-title">{selectedBooking.id}</h2>
              </div>
              <button
                className={styles.closeButton}
                onClick={() => setSelectedBooking(null)}
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            <div className={styles.detailsGrid}>
              <div><span>Applicant</span><strong>{selectedBooking.applicant_name}</strong></div>
              <div><span>Email</span><strong>{selectedBooking.applicant_email}</strong></div>
              <div><span>Phone</span><strong>{selectedBooking.applicant_phone}</strong></div>
              <div><span>Venue</span><strong>{selectedBooking.venue}</strong></div>
              <div><span>Facility</span><strong>{selectedBooking.facility}</strong></div>
              <div><span>Arrangement</span><strong>{selectedBooking.arrangement}</strong></div>
              <div><span>AC</span><strong>{selectedBooking.air_conditioning ? "AC" : "No AC"}</strong></div>
              <div><span>Date</span><strong>{selectedBooking.booking_date}</strong></div>
              <div><span>Preferred time</span><strong>{selectedBooking.preferred_time}</strong></div>
              <div><span>Estimated amount</span><strong>₹{selectedBooking.estimated_amount.toLocaleString("en-IN")}</strong></div>
              <div><span>Current status</span><strong>{selectedBooking.status}</strong></div>
              <div><span>Request received</span><strong>{new Date(selectedBooking.created_at).toLocaleString("en-IN")}</strong></div>
            </div>

            <div className={styles.modalActions}>
              <button
                className={styles.rejectButton}
                disabled={updatingId === selectedBooking.id}
                onClick={() => updateStatus(selectedBooking.id, "Rejected")}
              >
                Reject
              </button>
              <button
                className={styles.approveButton}
                disabled={updatingId === selectedBooking.id}
                onClick={() => updateStatus(selectedBooking.id, "Approved")}
              >
                Approve
              </button>
            </div>
          </section>
        </div>
      )}

      <footer className={styles.footer}>
        KSIJ Mumbai · Booking Administration
      </footer>
    </main>
  );
}
