# TEKO on Replit

This is the imported React Native / Expo application. Keep its existing structure and stack.

## Run

- Runtime: Node.js 22 (the package requires Node >=22.13).
- Install dependencies with `npm ci`.
- Press **Run** to launch the **TEKO** workflow, or run `BROWSER=none npm run web` in the Replit shell. `BROWSER=none` prevents Expo from trying to launch a desktop browser on the server.
- Expo serves the web preview on port 5000, listening on the LAN interface for Replit's proxy.
- For native development, use `npm start` and connect a compatible Expo Go client. Native-device access may require an Expo tunnel or another reachable network connection; the browser preview does not validate iOS/Android.

## Current scope

The app uses demo data and local state. No backend credentials are needed to preview it. Authentication, payments, and live delivery tracking are not connected to real services.

Web support uses React Native Web with the same application entry point; no separate web app or framework migration was introduced.

Expo may report that its optional desktop React Native DevTools cannot launch because a system library is missing. This does not prevent the web preview from running; use the browser's developer tools for web debugging. The splash animation also reports a web-only warning and falls back to JavaScript animation.
