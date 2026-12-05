import React from "react";
import { Composition } from "remotion";
import remotionPropsSchema from "../../../config/schemas/remotion_props.schema.json";
import sampleProps from "../sample_props.json";
import {
  PuffyHeroComposition,
  type PuffyRemotionProps,
} from "./PuffyHeroComposition";
import { Act01WoolMeadowStage } from "./scenes/Act01WoolMeadowStage";
import { Act01TriggerGunShot } from "./scenes/Act01TriggerGunShot";
import { Act01GunBarrelIntro } from "./scenes/Act01GunBarrelIntro";
import {
  Act01GunOneShot,
  ACT01_GUN_ONESHOT_FRAMES,
} from "./scenes/Act01GunOneShot";
import { Act01MasterDraft } from "./scenes/Act01MasterDraft";
import { Act01MasterComposition } from "./scenes/Act01MasterComposition";
import { Act02BedroomSanctuaryComposition } from "./scenes/Act02BedroomSanctuaryComposition";
import { Act03MattressAnatomyComposition } from "./scenes/Act03MattressAnatomyComposition";
import { Act04InteractiveWebappOutro } from "./scenes/Act04InteractiveWebappOutro";
import { PuffyMasterCommercial } from "./scenes/PuffyMasterCommercial";
import { Act00StudioStage } from "./components/studio/Act00StudioStage";
import saasDemoConfig from "../site-configs/templates/saas-demo.json";
import { universalWebAppSchema } from "./schemas/templates/universalWebAppSchema";
import {
  MASTER_TOTAL_FRAMES,
  SaaSMasterCommercialTemplate,
} from "./scenes/templates/SaaSMasterCommercialTemplate";

const FPS = 30;
const DEFAULT_FRAMES = remotionPropsSchema.properties.durationInFrames.default ?? 300;
const saasTemplateProps = universalWebAppSchema.parse(saasDemoConfig);

export const RemotionRoot: React.FC = () => {
  const baseProps: PuffyRemotionProps = {
    durationInFrames: sampleProps.durationInFrames ?? DEFAULT_FRAMES,
    aspectRatio: sampleProps.aspectRatio as "16:9" | "9:16",
    kenBurnsZoomIntensity: sampleProps.kenBurnsZoomIntensity,
    mattressLayerTransition:
      sampleProps.mattressLayerTransition as "pillowy-float-in" | "fade-scale",
    brandBadgeAsset: sampleProps.brandBadgeAsset,
  };

  return (
    <>
      <Composition
        id="PuffyHeroVideo"
        component={PuffyHeroComposition}
        durationInFrames={baseProps.durationInFrames}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          ...baseProps,
          aspectRatio: "16:9",
        }}
      />
      <Composition
        id="PuffyHeroVertical"
        component={PuffyHeroComposition}
        durationInFrames={baseProps.durationInFrames}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{
          ...baseProps,
          aspectRatio: "9:16",
        }}
      />
      <Composition
        id="Act01GunOneShot"
        component={Act01GunOneShot}
        durationInFrames={ACT01_GUN_ONESHOT_FRAMES}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act01GunBarrelIntro"
        component={Act01GunBarrelIntro}
        durationInFrames={45}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act01TriggerGunShot"
        component={Act01TriggerGunShot}
        durationInFrames={120}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act01WoolMeadowStage"
        component={Act01WoolMeadowStage}
        durationInFrames={360}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act01MasterDraft"
        component={Act01MasterDraft}
        durationInFrames={810}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act01MasterComposition"
        component={Act01MasterComposition}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act02BedroomSanctuary"
        component={Act02BedroomSanctuaryComposition}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act03MattressAnatomy"
        component={Act03MattressAnatomyComposition}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Act04InteractiveWebappOutro"
        component={Act04InteractiveWebappOutro}
        durationInFrames={390}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="PuffyMasterCommercial"
        component={PuffyMasterCommercial}
        durationInFrames={1890}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="SaaSMasterCommercialTemplate"
        component={SaaSMasterCommercialTemplate}
        durationInFrames={MASTER_TOTAL_FRAMES}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={saasTemplateProps}
      />
      <Composition
        id="TestStudioStage"
        component={Act00StudioStage}
        durationInFrames={90}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          model: "lux",
          showDirtyBackdrop: true,
          backdropWipeProgress: 0,
          baseBackground: "#FFFFFF",
          showShadow: true,
          shadowMode: "contact",
        }}
      />
    </>
  );
};
