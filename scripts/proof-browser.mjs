// Keep the contributor's Chromium override and WebGL settings identical
// for the automated browser proof and the explicit screenshot capture.
export function proofBrowserLaunchOptions(env = process.env) {
  return {
    ...(env.CHROMIUM_BIN ? { executablePath: env.CHROMIUM_BIN } : {}),
    args: ['--enable-webgl', '--enable-unsafe-swiftshader'],
  };
}
