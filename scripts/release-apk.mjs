// Publishes releases/android/poppy-the-cat.apk as GitHub release v<package.json version>; the
// installed APK's update check reads the latest release. Needs the GitHub CLI (gh), logged in.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const APK = 'releases/android/poppy-the-cat.apk';
const GH = process.env.GH || (process.platform === 'win32' && existsSync('C:/Program Files/GitHub CLI/gh.exe') ? 'C:/Program Files/GitHub CLI/gh.exe' : 'gh');

if (!existsSync(APK)) throw new Error(`${APK} is missing: run npm run build:apk first`);
const head = execFileSync('git', ['rev-parse', 'HEAD']).toString().trim();
execFileSync(GH, ['release', 'create', `v${version}`, APK, '--target', head, '--title', `Poppy the Cat ${version}`, '--notes', `Android APK ${version}`], { stdio: 'inherit' });
