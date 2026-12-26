// Builds a standalone Android app and installs it on the connected device.
// An installed version is updated in place, so it keeps its data.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir, networkInterfaces } from 'node:os';
import { join } from 'node:path';

const PACKAGE = 'app.minimalexpenses';
const client = join(import.meta.dirname, '../apps/client');
const android = join(client, 'android');

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

const firstExisting = (...paths) => paths.find((path) => path && existsSync(path));

const ANDROID_HOME = firstExisting(process.env.ANDROID_HOME, join(homedir(), 'Library/Android/sdk'));
const JAVA_HOME = firstExisting(
  process.env.JAVA_HOME,
  '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home',
);
if (!ANDROID_HOME) fail('Android SDK not found. Set ANDROID_HOME.');
if (!JAVA_HOME) fail('Java 17 not found. Set JAVA_HOME.');

const adbPath = join(ANDROID_HOME, 'platform-tools/adb');
const adb = (...args) => execFileSync(adbPath, args, { encoding: 'utf8' }).trim();

function findDevice() {
  const lines = adb('devices').split('\n').slice(1).filter(Boolean);
  const states = lines.map((line) => line.split('\t'));
  if (states.some(([, state]) => state === 'unauthorized')) {
    fail('Accept the debugging prompt on the phone, then run this again.');
  }
  const online = states.filter(([, state]) => state === 'device').map(([serial]) => serial);
  if (process.env.ANDROID_SERIAL) {
    if (online.includes(process.env.ANDROID_SERIAL)) return process.env.ANDROID_SERIAL;
    fail(`${process.env.ANDROID_SERIAL} is not connected.`);
  }

  // A phone wins over an emulator. The same phone can be listed twice over Wi-Fi.
  const phones = new Map(
    online
      .filter((serial) => !serial.startsWith('emulator-'))
      .map((serial) => [adb('-s', serial, 'shell', 'getprop', 'ro.serialno'), serial]),
  );
  const candidates = phones.size > 0 ? [...phones.values()] : online;
  if (candidates.length === 0) fail('No Android device is connected. See "Install on a phone" in the README.');
  if (candidates.length > 1) fail(`Choose a device with ANDROID_SERIAL: ${candidates.join(', ')}`);
  return candidates[0];
}

function localApiUrl(serial) {
  // The emulator reaches this computer through a fixed address.
  if (serial.startsWith('emulator-')) return 'http://10.0.2.2:3000';
  const interfaces = networkInterfaces();
  const address = ['en0', 'en1', ...Object.keys(interfaces)]
    .flatMap((name) => interfaces[name] ?? [])
    .find(({ family, internal }) => family === 'IPv4' && !internal)?.address;
  if (!address) fail('No network address found. Connect to Wi-Fi or set EXPO_PUBLIC_API_URL.');
  return `http://${address}:3000`;
}

async function warnIfUnreachable(url) {
  const fromHere = url.replace('//10.0.2.2:', '//127.0.0.1:');
  try {
    const response = await fetch(`${fromHere}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
    if (response.ok) return;
  } catch {
    // Reported below.
  }
  console.warn(`Warning: the API does not respond at ${url}. The app will install but cannot sign in until it does.`);
}

function run(command, args, cwd, env) {
  const { status } = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (status !== 0) fail(`${command} failed.`);
}

const serial = findDevice();
const apiUrl = process.env.EXPO_PUBLIC_API_URL || localApiUrl(serial);
const abi = adb('-s', serial, 'shell', 'getprop', 'ro.product.cpu.abi');
const model = adb('-s', serial, 'shell', 'getprop', 'ro.product.model');
console.log(`Device: ${model} (${serial})\nAPI: ${apiUrl}\n`);
await warnIfUnreachable(apiUrl);

const env = { ...process.env, ANDROID_HOME, JAVA_HOME, EXPO_PUBLIC_API_URL: apiUrl, NODE_ENV: 'production' };
run('pnpm', ['exec', 'expo', 'prebuild', '--platform', 'android', '--no-install'], client, env);
// Gradle does not track the API address, so the JavaScript bundle is always rebuilt.
run(
  './gradlew',
  [':app:createBundleReleaseJsAndAssets', '--rerun', ':app:assembleRelease', `-PreactNativeArchitectures=${abi}`],
  android,
  env,
);
run(adbPath, ['-s', serial, 'install', '-r', join(android, 'app/build/outputs/apk/release/app-release.apk')], client, env);
run(adbPath, ['-s', serial, 'shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`], client, env);
console.log('\nInstalled.');
