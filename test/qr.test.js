"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { getJoinSvg, createPoller } = require("../qr.js");

const ok = (body) => async () => ({ ok: true, status: 200, json: async () => body });

test("valid url yields svg", async () => {
  const r = await getJoinSvg({ endpoint: "x", fetchImpl: ok({ url: "http://192.168.1.10:8081/join?c=abc" }) });
  assert.ok(r.svg.startsWith("<svg"));
});
test("https url accepted", async () => {
  const r = await getJoinSvg({ endpoint: "x", fetchImpl: ok({ url: "https://example.test/join?c=abc" }) });
  assert.ok(r.svg.startsWith("<svg"));
});
test("500 -> null", async () => {
  const f = async () => ({ ok: false, status: 500, json: async () => ({}) });
  assert.strictEqual(await getJoinSvg({ endpoint: "x", fetchImpl: f }), null);
});
test("thrown error -> null", async () => {
  const f = async () => { throw new Error("boom"); };
  assert.strictEqual(await getJoinSvg({ endpoint: "x", fetchImpl: f }), null);
});
test("timeout -> null", async () => {
  const f = (u, { signal }) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new Error("aborted"))));
  assert.strictEqual(await getJoinSvg({ endpoint: "x", fetchImpl: f, timeoutMs: 20 }), null);
});
test("bad schemes / shapes -> null", async () => {
  for (const url of ["javascript:x", "ftp://a/b", "", 5, null, undefined]) {
    assert.strictEqual(await getJoinSvg({ endpoint: "x", fetchImpl: ok({ url }) }), null, String(url));
  }
  assert.strictEqual(await getJoinSvg({ endpoint: "x", fetchImpl: ok(null) }), null);
});
test("overlong url -> null", async () => {
  const url = "http://a.test/join?c=" + "a".repeat(600);
  assert.strictEqual(await getJoinSvg({ endpoint: "x", fetchImpl: ok({ url }) }), null);
});

function fakeClock () {
  const q = [];
  return {
    q,
    schedule: (fn, ms) => { const h = { fn, ms, live: true }; q.push(h); return h; },
    cancel: (h) => { if (h) h.live = false; },
    live: () => q.filter((h) => h.live)
  };
}

test("poller: success schedules refreshMs; second start leaves a single live timer", async () => {
  const c = fakeClock(); const sent = [];
  const p = createPoller({ fetchSvg: async () => ({ svg: "<svg/>" }), send: (n, pl) => sent.push([n, pl]),
    schedule: c.schedule, cancel: c.cancel });
  await p.start({ endpoint: "x", refreshMs: 5000 });
  await p.start({ endpoint: "x", refreshMs: 5000 });
  assert.strictEqual(c.live().length, 1);
  assert.strictEqual(c.live()[0].ms, 5000);
  assert.deepStrictEqual(sent[0], ["GUESTQR_SVG", { svg: "<svg/>" }]);
  p.stop();
  assert.strictEqual(c.live().length, 0);
});
test("poller: failure sends NONE and retries after retryMs, then returns to refreshMs", async () => {
  const c = fakeClock(); const sent = [];
  let up = false;
  const p = createPoller({ fetchSvg: async () => (up ? { svg: "<svg/>" } : null), send: (n) => sent.push(n),
    retryMs: 30000, schedule: c.schedule, cancel: c.cancel, warn: () => {} });
  await p.start({ endpoint: "x", refreshMs: 3600000 });
  assert.deepStrictEqual(sent, ["GUESTQR_NONE"]);
  assert.strictEqual(c.live()[0].ms, 30000);
  up = true;
  const h = c.live()[0]; h.live = false; h.fn();
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(sent, ["GUESTQR_NONE", "GUESTQR_SVG"]);
  assert.strictEqual(c.live()[0].ms, 3600000);
});
test("poller: throwing send does not reject and still reschedules", async () => {
  const c = fakeClock();
  const p = createPoller({ fetchSvg: async () => null, send: () => { throw new Error("x"); },
    schedule: c.schedule, cancel: c.cancel, warn: () => {} });
  await p.start({ endpoint: "x", refreshMs: 1000 });
  assert.strictEqual(c.live().length, 1);
});
test("poller: warns once per outage (ok -> failing), with no URL or code", async () => {
  const c = fakeClock(); const warned = [];
  const results = [null, null, { svg: "<svg/>" }, null, "throw", null];
  const p = createPoller({
    fetchSvg: async () => { const r = results.shift(); if (r === "throw") throw new Error("http://x/join?c=SECRET"); return r; },
    send: () => {}, schedule: c.schedule, cancel: c.cancel, warn: (...a) => warned.push(a.join(" "))
  });
  const step = async () => { const h = c.live()[0]; h.live = false; h.fn(); await new Promise((r) => setImmediate(r)); };
  await p.start({ endpoint: "http://127.0.0.1:8081/qr", refreshMs: 1000 });
  assert.strictEqual(warned.length, 1); // first failure after start
  await step(); // still failing: silent
  assert.strictEqual(warned.length, 1);
  await step(); // recovers
  await step(); // fails again: one more warning
  assert.strictEqual(warned.length, 2);
  await step(); await step(); // still failing (throw, null): silent
  assert.strictEqual(warned.length, 2);
  for (const w of warned) {
    assert.doesNotMatch(w, /http|127\.0\.0\.1|8081|join|SECRET|c=/);
    assert.ok(!w.includes("\n"));
  }
});
