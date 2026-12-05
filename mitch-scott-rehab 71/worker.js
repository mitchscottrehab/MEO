// Sends the questionnaire Lead event to Meta's Conversions API, server side.
// Only the event, the page address and Meta's own browser IDs are sent:
// never the questionnaire answers, name, email or phone.
const PIXEL_ID = "2308202229914735";
const GRAPH = "https://graph.facebook.com/v22.0/";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/lead") {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
      if (!env.META_CAPI_TOKEN) return Response.json({ ok: false, error: "not configured" }, { status: 503 });
      let body = {};
      try { body = await request.json(); } catch (e) {}
      const eventId = typeof body.event_id === "string" ? body.event_id.slice(0, 64) : undefined;
      const source = typeof body.url === "string" && body.url.startsWith("https://meorehabperformance.com") ? body.url.slice(0, 500) : "https://meorehabperformance.com/";
      const user_data = {
        client_ip_address: request.headers.get("CF-Connecting-IP") || undefined,
        client_user_agent: request.headers.get("User-Agent") || undefined,
      };
      if (typeof body.fbp === "string" && body.fbp.startsWith("fb.")) user_data.fbp = body.fbp.slice(0, 200);
      if (typeof body.fbc === "string" && body.fbc.startsWith("fb.")) user_data.fbc = body.fbc.slice(0, 300);
      const payload = { data: [{
        event_name: "Lead",
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        event_source_url: source,
        user_data,
      }] };
      const r = await fetch(GRAPH + PIXEL_ID + "/events?access_token=" + encodeURIComponent(env.META_CAPI_TOKEN), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return Response.json({ ok: r.ok }, { status: r.ok ? 200 : 502 });
    }
    return env.ASSETS.fetch(request);
  },
};
