// Sends the questionnaire Lead event to Meta's Conversions API, server side.
// Only the event, the page address and Meta's own browser IDs are sent:
// never the questionnaire answers, name, email or phone.
const PIXEL_ID = "2308202229914735";
const GRAPH = "https://graph.facebook.com/v22.0/";
// The MEO app's database (Sydney). This key is the app's public one, already shipped in the app's own pages; it is not a secret.
// The secret is the enquiry code, kept in this Worker's settings as MEO_CODE and never in this file.
const MEO_API = "https://zqcabwhaihyegawtfiup.supabase.co";
const MEO_PUBLIC_KEY = "sb_publishable_roxGLYQK3rG8SwzkzPU0Ow_nXf1DZdl";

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
    // The "next step" questions: also put the enquiry in the practice's pipeline (the MEO app), so it isn't only an email.
    // Only the first name, phone, email and which page it came from are passed on. The answers are never sent here.
    // Does nothing until the MEO_CODE secret is saved on this Worker (Mitch enters it himself in Cloudflare).
    if (url.pathname === "/api/enquiry") {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
      if (!env.MEO_CODE) return Response.json({ ok: false, error: "not configured" }, { status: 503 });
      const origin = request.headers.get("Origin") || "";
      if (!/^https:\/\/(www\.)?meorehabperformance\.com$/.test(origin)) return Response.json({ ok: false }, { status: 403 });
      let body = {};
      try { body = await request.json(); } catch (e) {}
      const clean = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n) : "");
      const name = clean(body.name, 80), phone = clean(body.phone, 30), email = clean(body.email, 120).toLowerCase();
      const page = body.page === "Momentum page" || body.page === "Homepage" ? body.page : "other page";
      if (!name || phone.replace(/\D/g, "").length < 8 || !/^\S+@\S+\.\S+$/.test(email)) return Response.json({ ok: false }, { status: 400 });
      const r = await fetch(MEO_API + "/rest/v1/rpc/add_enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: MEO_PUBLIC_KEY, Authorization: "Bearer " + MEO_PUBLIC_KEY },
        body: JSON.stringify({ p_code: env.MEO_CODE, p_name: name, p_phone: phone, p_email: email, p_source: "Website (" + page + ")" }),
      });
      return Response.json({ ok: r.ok }, { status: r.ok ? 200 : 502 });
    }
    return env.ASSETS.fetch(request);
  },
};
