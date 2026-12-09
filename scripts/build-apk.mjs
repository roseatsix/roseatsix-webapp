// Builds the signed Android APK into releases/android (gitignored).
// Run: npm run build:apk   then   npm run release:apk   (publishes it as a GitHub release)
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
export const APK = 'releases/android/poppy-the-cat.apk';

if (!existsSync('android/keystore.properties')) throw new Error('android/keystore.properties is missing (release signing)');

run('npm run build');
run('npx cap sync android');
// Drive C: on this PC is full: Gradle's cache and temp files live on D: unless set otherwise.
const gradleHome = process.env.GRADLE_USER_HOME || 'D:/Android/gradle';
const tmp = process.env.POPPY_BUILD_TMP || 'D:/Android/tmp';
mkdirSync(tmp, { recursive: true });
run(process.platform === 'win32' ? `"${join(process.cwd(), 'android', 'gradlew.bat')}" assembleRelease` : './gradlew assembleRelease', {
  cwd: 'android',
  env: { ...process.env, GRADLE_USER_HOME: gradleHome, TEMP: tmp, TMP: tmp, GRADLE_OPTS: `-Djava.io.tmpdir=${tmp}` }
});

mkdirSync('releases/android', { recursive: true });
copyFileSync('android/app/build/outputs/apk/release/app-release.apk', APK);
console.log(`APK ${version}: ${APK}`);
