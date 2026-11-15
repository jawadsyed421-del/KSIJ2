import { createClient } from "@supabase/supabase-js";
import { hasAdminSession } from "../../../../lib/admin-auth";

export const runtime = "nodejs";

function getAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET() {
  if (!await hasAdminSession()) {
    return Response.json({ error: "Admin sign-in required." }, { status: 401 });
  }

  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return Response.json({ error: "Supabase server credentials are not configured." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("venue_bookings")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return Response.json({ error: `Could not load bookings: ${error.message}` }, { status: 502 });
  }

  return Response.json({ bookings: data });
}

export async function PATCH(request) {
  if (!await hasAdminSession()) {
    return Response.json({ error: "Admin sign-in required." }, { status: 401 });
  }

  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return Response.json({ error: "Supabase server credentials are not configured." }, { status: 503 });
  }

  let update;
  try {
    update = await request.json();
  } catch {
    return Response.json({ error: "Invalid booking update." }, { status: 400 });
  }

  if (
    typeof update?.id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(update.id) ||
    !["Approved", "Rejected"].includes(update.status)
  ) {
    return Response.json({ error: "Invalid booking id or status." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("venue_bookings")
    .update({ status: update.status })
    .eq("id", update.id)
    .select()
    .single();

  if (error) {
    return Response.json({ error: `Could not update booking: ${error.message}` }, { status: 502 });
  }

  return Response.json({ booking: data });
}
