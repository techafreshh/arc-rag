import { defineConfig, devices } from '@playwright/test';

// AC6 streaming proof: two origins, same hook vocabulary.
// - "static-twin": the self-contained index.html twin served over plain
//   HTTP (python -m http.server on the repo root). Deterministic 900 ms
//   answer timer plus one `GET api/copilotkit` reachability probe per
//   send/retry (200 sentinel on bare-static hosts, still zero console
//   errors); the probe's observed outcome drives the AC15 banner.
// - "nextjs-live": the production Next.js shell (next start on :3000).
//   Without a provisioned backend the deterministic offline example lands
//   in the message-assistant bubble (labelled as illustrative, with the
//   same sources/code/figure contract as the twin); with a backend the
//   streamed reply lands instead. Either way chat-status settles to
//   "Answer complete".
//
// Only hooks verified to exist in this checkout are used here
// (composer, composer-input, send-button, suggestion-card,
// message-user, user-message, loading-state, streaming-indicator,
// tool-activity, message-assistant, copy-answer, chat-status).
// message-assistant / streaming-indicator / copy-answer carry the AC6
// present-then-absent sequence this spec proves, and copy-answer carries
// the AC8 click-to-Copied proof; send-button /
// message-user / welcome-subline / composer-hint / header-wordmark /
// header-source-tag / header-tag / header-docs-link / image-lightbox are the shared shell
// vocabulary the black-box suite
// queries, so both shells expose them verbatim. composer-hint carries the
// AC12 `Enter to send` copy next to the composer.
export default defineConfig({
  testDir: './e2e',
  // Default timeouts are sufficient: the twin answers in ~900 ms and the
  // live shell settles (MIN_LOADING_MS floor, 10 s no-backend fallback)
  // well inside the per-assertion windows set in the spec.
  timeout: 120_000,
  expect: {
    timeout: 30_000,
  },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  projects: [
    {
      name: 'static-twin',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:8099',
      },
    },
    {
      name: 'nextjs-live',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:3000',
      },
    },
  ],
  webServer: [
    {
      command: 'python3 -m http.server 8099',
      cwd: '..',
      url: 'http://127.0.0.1:8099/',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'npx next start --port 3000',
      url: 'http://127.0.0.1:3000/',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
