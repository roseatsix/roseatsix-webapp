// Builds the signed Android APK and stages it for Firebase Hosting (the in-app update check).
// Run: npm run build:apk   then   firebase deploy --only hosting
//
// 1. Web build without the previous APK inside (POPPY_APK=1), 2. cap sync, 3. Gradle assembleRelease,
// 4. copy to releases/android (kept, gitignored) and dist/android with version.json.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const NAME = 'poppy-the-cat.apk';

if (!existsSync('android/keystore.properties')) throw new Error('android/keystore.properties is missing (release signing)');

run('npm run build', { env: { ...process.env, POPPY_APK: '1' } });
run('npx cap sync android');
// Drive C: on this PC is full: Gradle's cache and temp files live on D: unless set otherwise.
const gradleHome = process.env.GRADLE_USER_HOME || 'D:/Android/gradle';
const tmp = process.env.POPPY_BUILD_TMP || 'D:/Android/tmp';
mkdirSync(tmp, { recursive: true });
run(process.platform === 'win32' ? `"${join(process.cwd(), 'android', 'gradlew.bat')}" assembleRelease` : './gradlew assembleRelease', {
  cwd: 'android',
  env: { ...process.env, GRADLE_USER_HOME: gradleHome, TEMP: tmp, TMP: tmp, GRADLE_OPTS: `-Djava.io.tmpdir=${tmp}` }
});

const built = 'android/app/build/outputs/apk/release/app-release.apk';
const info = JSON.stringify({ version, apk: NAME }, null, 2) + '\n';
for (const dir of ['releases/android', 'dist/android']) {
  mkdirSync(dir, { recursive: true });
  copyFileSync(built, join(dir, NAME));
  writeFileSync(join(dir, 'version.json'), info);
}
console.log(`APK ${version}: releases/android/${NAME}`);
