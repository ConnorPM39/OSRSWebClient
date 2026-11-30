// Cloudflare Worker that passes OSRS hiscores requests through and adds
// the CORS header browsers need. Usage: https://<worker-url>/?player=Zezima
// The real hiscores address that the Worker fetches from.
const HISCORES_URL = "https://secure.runescape.com/m=hiscore_oldschool/index_lite.json";

// Cloudflare calls this fetch() function every time someone visits the Worker's URL.
// "request" holds details about that visit, including the full URL.
export default {
  async fetch(request) {
    // Read the ?player=... part of the URL. Gives null if it's missing.
    const player = new URL(request.url).searchParams.get("player");
    // No player name? Answer with status 400 ("bad request") and a hint.
    if (!player) {
      return reply(JSON.stringify({ error: "Add ?player=NAME to the URL" }), 400);
    }

    // Ask the Jagex hiscores for this player, and wait for the answer.
    const upstream = await fetch(`${HISCORES_URL}?player=${encodeURIComponent(player)}`);
    // Pass Jagex's answer and status (200 found, 404 not found) straight back to the browser.
    return reply(await upstream.text(), upstream.status);
  },
};

// Build the response sent back to the browser, with the headers it needs.
function reply(body, status) {
  return new Response(body, {
    status,
    headers: {
      // Tells the browser the body is JSON.
      "Content-Type": "application/json",
      // The CORS header: lets a page on any website read this response. This is why the Worker exists.
      "Access-Control-Allow-Origin": "*",
      // Lets browsers and Cloudflare reuse an answer for 60 seconds instead of asking Jagex again.
      "Cache-Control": "max-age=60",
    },
  });
}
