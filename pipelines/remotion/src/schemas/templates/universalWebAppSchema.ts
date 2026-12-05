import { z } from "zod";

const nonEmptyString = z.string().trim().min(1);
const fourLayerLabels = nonEmptyString.refine(
  (value) => value.split(/\r?\n/).filter((label) => label.trim().length > 0).length === 4,
  "glassLayerLabels must contain four non-empty newline-separated labels",
);

export const universalWebAppSchema = z
  .object({
    brand: z
      .object({
        name: nonEmptyString,
        domain: nonEmptyString,
        logoUrl: nonEmptyString,
        primaryColor: z.string().regex(/^#[\da-fA-F]{6}$/),
        accentNeonColor: z.string().regex(/^#[\da-fA-F]{6}$/),
        bgDarkColor: z.string().regex(/^#[\da-fA-F]{6}$/),
      })
      .strict(),
    hook: z
      .object({
        slamLines: nonEmptyString.refine(
          (value) =>
            value.split(/\r?\n/).filter((line) => line.trim().length > 0).length === 3,
          "slamLines must contain three non-empty newline-separated phrases",
        ),
        triggerButtonText: nonEmptyString,
      })
      .strict(),
    act2Architecture: z
      .object({
        title: nonEmptyString,
        subtitle: nonEmptyString,
        glassLayerLabels: fourLayerLabels,
      })
      .strict(),
    act3Features: z
      .array(
        z
          .object({
            title: nonEmptyString,
            metricValue: nonEmptyString,
            metricLabel: nonEmptyString,
            description: nonEmptyString,
          })
          .strict(),
      )
      .min(3)
      .max(4),
    act4Outro: z
      .object({
        appUrl: z.url(),
        ctaHeadline: nonEmptyString,
        ctaButtonText: nonEmptyString,
        screenshotPath: nonEmptyString,
      })
      .strict(),
  })
  .strict();

export type UniversalWebAppProps = z.infer<typeof universalWebAppSchema>;
