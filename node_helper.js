"use strict";
const NodeHelper = require("node_helper");
const { getJoinSvg, createPoller } = require("./qr.js");

module.exports = NodeHelper.create({
  start () {
    this.poller = createPoller({
      fetchSvg: (cfg) => getJoinSvg({ endpoint: cfg.endpoint }),
      send: (n, p) => this.sendSocketNotification(n, p)
    });
  },

  socketNotificationReceived (n, cfg) {
    if (n !== "GUESTQR_START" || !cfg || typeof cfg.endpoint !== "string") return;
    this.poller.start(cfg).catch(() => {}); // replaces any running timer; fetches now so a new client gets a code
  }
});
