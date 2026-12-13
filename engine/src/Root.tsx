import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/spin/Bridge";

// One composition for now: the seaside-world engine, ported from whale-short so the
// factory can render this look in the cloud. New episodes become new story.ts timelines.
export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="WhatIfShort"
      component={BridgeShort}
      durationInFrames={BRIDGE_FRAMES}
      fps={30}
      width={1080}
      height={1920}
    />
  </>
);
