import { Config } from "@remotion/cli/config";
Config.setVideoImageFormat("jpeg");
Config.setChromiumOpenGlRenderer("angle");

// GitHub's machines have no GPU, and Chrome 137+ refuses software WebGL unless it is
// asked for explicitly. Angle on SwiftShader is the software path that works inside a
// container; --no-sandbox and /dev/shm are the usual fixes for the GPU process dying
// there ("BindToCurrentSequence failed"). Locally (no CI) nothing changes: D3D on
// Windows already has a software fallback.
if (process.env.CI === "true") {
  Config.setChromiumOpenGlRenderer("swangle");
  Config.setChromiumFlags([
    "--enable-unsafe-swiftshader",
    "--no-sandbox",
    "--disable-gpu-sandbox",
    "--disable-dev-shm-usage",
  ]);
}
