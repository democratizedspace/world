// Keep the contributor's Chromium override and WebGL settings identical
// for the automated browser proof and the explicit screenshot capture.
export function proofBrowserLaunchOptions(env = process.env) {
  return {
    ...(env.CHROMIUM_BIN ? { executablePath: env.CHROMIUM_BIN } : {}),
    args: ['--enable-webgl', '--enable-unsafe-swiftshader'],
  };
}

// Capture and changelog references share one exact filename contract.
export const isScreenshotPath = value => typeof value==='string'&&value.endsWith('.png')&&
  /^docs\/images\/[A-Za-z0-9][A-Za-z0-9_.-]*\.png$/.test(value);

// A capture is an immutable milestone artifact, never a refresh of an old image.
export function proofCaptureOutput(args) {
  if(args.length!==2||args[0]!=='--output'||!isScreenshotPath(args[1]))
    throw new Error('Usage: npm run capture:proof -- --output docs/images/unique-milestone.png');
  return args[1];
}
