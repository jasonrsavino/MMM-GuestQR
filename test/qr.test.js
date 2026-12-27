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

test("poller: fetches immediately, repeats, and a second start does not duplicate timers", async () => {
  let fetches = 0; const sent = [];
  const p = createPoller({
    fetchSvg: async () => { fetches++; return { svg: "<svg/>" }; },
    send: (n, pl) => sent.push([n, pl])
  });
  await p.start({ endpoint: "x", refreshMs: 30 });
  await p.start({ endpoint: "x", refreshMs: 30 });
  assert.strictEqual(fetches, 2); // one immediate per start
  await new Promise((r) => setTimeout(r, 100));
  p.stop();
  const after = fetches;
  await new Promise((r) => setTimeout(r, 80));
  assert.strictEqual(fetches, after, "stopped");
  // single timer: ~3 ticks in 100ms, a duplicate would give ~6
  assert.ok(after - 2 <= 4, `ticks=${after - 2}`);
  assert.deepStrictEqual(sent[0], ["GUESTQR_SVG", { svg: "<svg/>" }]);
});
test("poller: null result sends GUESTQR_NONE", async () => {
  const sent = [];
  const p = createPoller({ fetchSvg: async () => null, send: (n) => sent.push(n) });
  await p.start({ endpoint: "x", refreshMs: 100000 });
  p.stop();
  assert.deepStrictEqual(sent, ["GUESTQR_NONE"]);
});
