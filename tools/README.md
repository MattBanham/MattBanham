# Rebuilding the profile images

The profile README is the portfolio site (`../github page`) rendered section by section.

1. Serve the site: `cd "../github page" && python3 -m http.server 8765 --bind 127.0.0.1`
2. Capture both themes one at a time (headless Chromium from the Playwright cache, one session, virtual time; running both at once can freeze the demos):
   `node tools/capture.mjs light /tmp/cap/light` and `node tools/capture.mjs dark /tmp/cap/dark`
3. Encode: `tools/encode.sh /tmp/cap` (static sections with cwebp, animated ones with img2webp; the lab is scaled to 1250px to keep it near 2MB).

The Virtual Assistant light/dark GIF cards use native captures from the running application, composited into the corresponding portfolio section. Keep these separately recorded assets when regenerating the other profile sections.
