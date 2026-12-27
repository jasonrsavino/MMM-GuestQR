/* MMM-GuestQR: shows the guest-door join QR. The QR is rendered server-side (node_helper). */
/* global Module */
Module.register("MMM-GuestQR", {
  defaults: {
    endpoint: "http://127.0.0.1:8081/qr",
    refreshMs: 3600000,
    caption: "Scan for remote",
    size: 140
  },

  getStyles () { return ["MMM-GuestQR.css"]; },

  start () {
    this.wrapper = null;
    this.box = null;
    this.pending = null; // latest payload that arrived before getDom()
    this.sendSocketNotification("GUESTQR_START", {
      endpoint: this.config.endpoint,
      refreshMs: this.config.refreshMs
    });
  },

  // Built once; later updates mutate these nodes (never updateDom()).
  getDom () {
    if (this.wrapper) return this.wrapper;
    const w = document.createElement("div");
    w.className = "guestqr";
    w.style.display = "none";
    const box = document.createElement("div");
    box.className = "guestqr-box";
    box.style.width = box.style.height = `${this.config.size}px`;
    const cap = document.createElement("div");
    cap.className = "guestqr-caption";
    cap.textContent = this.config.caption;
    w.appendChild(box);
    w.appendChild(cap);
    this.wrapper = w;
    this.box = box;
    if (this.pending) this.apply(this.pending.n, this.pending.p);
    return w;
  },

  socketNotificationReceived (n, p) {
    if (!this.wrapper) { this.pending = { n, p }; return; }
    this.apply(n, p);
  },

  apply (n, p) {
    if (n === "GUESTQR_SVG" && p && typeof p.svg === "string") {
      // SVG is generated locally by the qrcode library from a validated http(s) URL.
      this.box.innerHTML = p.svg;
      this.wrapper.style.display = "";
    } else if (n === "GUESTQR_NONE") {
      this.wrapper.style.display = "none";
      this.box.innerHTML = "";
    }
  }
});
