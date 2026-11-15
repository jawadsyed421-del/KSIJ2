import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return Response.json(
      { error: "Public event listings are not configured on the server." },
      { status: 503 }
    );
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("venue_bookings")
    .select("id,venue,facility,arrangement,booking_date,preferred_time")
    .eq("status", "Approved")
    .gte("booking_date", today)
    .order("booking_date", { ascending: true });

  if (error) {
    return Response.json(
      { error: `Could not load upcoming events: ${error.message}` },
      { status: 502 }
    );
  }

  const events = data.map((booking) => ({
    id: booking.id,
    category: "Community",
    title: `${booking.arrangement} · ${booking.facility}`,
    date: new Date(`${booking.booking_date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    time: booking.preferred_time,
    venue: booking.venue,
  }));

  return Response.json({ events }, { headers: { "Cache-Control": "no-store" } });
}
