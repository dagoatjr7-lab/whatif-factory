import { Config } from "@remotion/cli/config";
Config.setVideoImageFormat("jpeg");
Config.setChromiumOpenGlRenderer("angle");

// GitHub's runner has no GPU, and Chrome 137+ refuses software WebGL unless it is asked
// for by name, so frame 0 died with "Error creating WebGL context". Under CI we render on
// Angle over SwiftShader and pass the container flags the GPU process needs. Locally
// (no CI) nothing changes: D3D on Windows already falls back to software.
if (process.env.CI === "true") {
  Config.setChromiumOpenGlRenderer("swangle");
  Config.setChromiumFlags({
    "enable-unsafe-swiftshader": true,
    "no-sandbox": true,
    "disable-gpu-sandbox": true,
    "disable-dev-shm-usage": true,
  });
}
