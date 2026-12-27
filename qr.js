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

// One poller per helper: a repeated start (second browser) replaces the timer, never adds one.
function createPoller ({ fetchSvg, send }) {
  let timer = null;
  const tick = async (cfg) => {
    const r = await fetchSvg(cfg);
    if (r) send("GUESTQR_SVG", { svg: r.svg });
    else send("GUESTQR_NONE");
  };
  return {
    async start (cfg) {
      clearInterval(timer);
      const ms = Number(cfg.refreshMs) > 0 ? Number(cfg.refreshMs) : 3600000;
      timer = setInterval(() => tick(cfg), ms);
      await tick(cfg);
    },
    stop () { clearInterval(timer); timer = null; }
  };
}

module.exports = { getJoinSvg, createPoller };
