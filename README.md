# MMM-GuestQR

A [MagicMirror²](https://magicmirror.builders/) module that shows a QR code a household guest can scan to get a phone remote. The code comes from a local service, **guest-door**, which must be running on the same machine: this module does nothing useful without it.

The module asks `GET http://127.0.0.1:8081/qr`, which returns `{"url":"http://192.168.1.10:8081/join?c=<code>"}`. The QR is rendered on the MagicMirror server (node_helper) and the SVG is sent to the browser. The code rotates daily, so the module re-fetches hourly. If guest-door is unreachable or returns anything unexpected, the module hides itself.

## Install

```sh
cd ~/MagicMirror/modules
git clone https://github.com/jasonrsavino/MMM-GuestQR
cd MMM-GuestQR && npm install --omit=dev
```

## Config

```js
{
  module: "MMM-GuestQR",
  position: "bottom_center",
  config: {
    endpoint: "http://127.0.0.1:8081/qr", // guest-door QR endpoint
    refreshMs: 3600000,                   // re-fetch interval (1 hour)
    caption: "Scan for remote",
    size: 140                             // px
  }
}
```

## Show only on a page (MMM-pages)

Add `"MMM-GuestQR"` to the module list of the page where it should appear (for example the page 1 / "Anonymous" list in your MMM-pages `modules` array), and give it a `position` in the module config.

## Tests

`npm test` (uses `node --test`).

## License

MIT
