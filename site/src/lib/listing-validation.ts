import Ajv2020 from "ajv/dist/2020.js";
import type { StarkAiDeveloperListing } from "./plugin-listing";

interface ListingSchema {
  type?: "object" | "array" | "string";
  properties?: Record<string, ListingSchema>;
  required?: string[];
  items?: ListingSchema;
  pattern?: string;
}

const object = (properties: Record<string, ListingSchema>) => ({
  type: "object" as const,
  properties,
  required: Object.keys(properties),
});

const text = { type: "string" } satisfies ListingSchema;

const texts = { type: "array", items: text } satisfies ListingSchema;

const ajv = new Ajv2020();

export const isListing = ajv.compile<StarkAiDeveloperListing>(
  object({
    plugin: object({
      name: text,
      version: text,
      displayName: text,
      shortDescription: text,
      longDescription: text,
      developerName: text,
      capabilities: texts,
      starterPrompts: texts,
      urls: object({
        website: text,
        chatgptPlugin: { ...text, pattern: "^https://chatgpt\\.com/plugins/" },
      }),
    }),
    skills: { type: "array", items: object({ name: text, intent: text }) },
  }),
);

export const isListingIdentity = ajv.compile<{
  pluginId: string;
  displayName: string;
  listingId: string;
  outputs: { portableProjection: string };
}>(
  object({
    pluginId: text,
    displayName: text,
    listingId: text,
    outputs: object({ portableProjection: text }),
  }),
);
