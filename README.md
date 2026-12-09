# Porag Chameleon (Android)

A 3D hide-and-seek game for Android. Paint yourself the colour of the ground,
blend in, and do not let the seekers catch you.

- **50 big maps** across 5 worlds (Green Village, Sandy Coast, Town Streets,
  Forest Camp, Night Market), each with 6-8 enterable houses, furniture,
  trees and paint pots — every map generated from its own seed.
- **Paint & blend gameplay**: copy the colour of any floor, road or carpet
  (or a paint pot). Matched colour + standing still = almost invisible.
- **Seeker AI** with vision cones, patrols, detection meter and chases.
  Spotted? Sprint to the BASE pad to escape.
- No ads, no accounts, no internet needed. English UI.

Built with Three.js in a WebView shell. Map generation and world physics are
in `web/logic.js` (unit-tested in Node: `node tools/test_logic.js`), the game
itself in `web/game.js` (headless smoke test: `node tools/test_game.js`).

## Build the APK

    tools/build_apk.sh

Uses the manual aapt2 -> javac -> d8 -> zipalign -> apksigner pipeline
(Android SDK build-tools 34 + JDK 17).

## License

MIT
