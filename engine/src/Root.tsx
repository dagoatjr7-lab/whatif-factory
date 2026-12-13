import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/spin/Bridge";
import { BridgeShort as SunWestShort, BRIDGE_FRAMES as SUNWEST_FRAMES } from "./videos/sunwest/Bridge";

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
    <Composition
      id="SunWest"
      component={SunWestShort}
      durationInFrames={SUNWEST_FRAMES}
      fps={30}
      width={1080}
      height={1920}
    />
  </>
);
