#!/usr/bin/env node
// The Expo app lives in artifacts/mobile, but `npx expo start` is often run
// from the repo root. Switch to the app and hand over to its own Expo CLI.
const path = require('path');

const mobileDir = path.resolve(__dirname, '../../artifacts/mobile');
process.chdir(mobileDir);
process.env.PWD = mobileDir;

let cli;
try {
  cli = require.resolve('expo/bin/cli', { paths: [mobileDir] });
} catch {
  console.error('Expo is not installed. Run `pnpm install` in the repo root first.');
  process.exit(1);
}
require(cli);
