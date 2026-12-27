"use strict";
const QRCode = require("qrcode");

const MAX_URL = 512;

async function getJoinSvg ({ endpoint, fetchImpl = fetch, timeoutMs = 5000 }) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(endpoint, { signal: ctl.signal });
    if (!res || !res.ok || res.status !== 200) return null;
    const body = await res.json();
    const url = body && body.url;
    if (typeof url !== "string" || url.length > MAX_URL || !/^https?:\/\//.test(url)) return null;
    const svg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#000", light: "#fff" } });
    return { svg };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// One poller per helper: a repeated start (second browser) replaces the schedule, never adds one.
// After a failure it retries after retryMs; after a success it waits refreshMs.
// Logs one line when fetching goes from working to failing (not on every retry), and never the
// endpoint, the join URL or the code.
function createPoller ({ fetchSvg, send, retryMs = 30000, schedule = setTimeout, cancel = clearTimeout,
  warn = console.warn }) {
  let timer = null;
  let gen = 0;
  let lastOk = true;
  const tick = async (cfg, myGen) => {
    let ok = false;
    try {
      const r = await fetchSvg(cfg);
      ok = !!r;
      if (myGen !== gen) return;
      if (r) send("GUESTQR_SVG", { svg: r.svg });
      else send("GUESTQR_NONE");
    } catch (e) {
      // never let a throwing fetch/send escape as an unhandled rejection
    }
    if (myGen !== gen) return;
    if (!ok && lastOk) {
      try { warn("MMM-GuestQR: no QR code from guest-door; retrying quietly"); } catch (e) { /* ignore */ }
    }
    lastOk = ok;
    const ms = Number(cfg.refreshMs) > 0 ? Number(cfg.refreshMs) : 3600000;
    timer = schedule(() => { tick(cfg, myGen).catch(() => {}); }, ok ? ms : retryMs);
  };
  return {
    start (cfg) {
      cancel(timer);
      return tick(cfg, ++gen);
    },
    stop () { gen++; cancel(timer); timer = null; }
  };
}

module.exports = { getJoinSvg, createPoller };
