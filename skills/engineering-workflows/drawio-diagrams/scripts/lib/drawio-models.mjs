import zlib from "node:zlib";

import { decodeBase64 } from "./drawio-base64.mjs";

const MAX_INFLATED_DIAGRAM_BYTES = 64 * 1024 * 1024;
const graphModel = /<mxGraphModel\b[\s\S]*?<\/mxGraphModel>/u;

const decodeXml = (value) =>
  value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

export const parseAttrs = (text = "") => {
  const attrs = {};

  for (const { groups } of text.matchAll(
    /(?<key>[:\w.-]+)\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)')/gu,
  )) {
    const { key, double, single } = groups;

    attrs[key] = decodeXml(double ?? single ?? "");
  }

  return attrs;
};

const inflateDiagramPayload = (payload) => {
  const compact = payload.replaceAll(/\s+/gu, "");
  const compressed = decodeBase64(compact);

  if (!compressed) {
    throw new Error("compressed diagram payload is not valid base64");
  }

  const inflated = zlib.inflateRawSync(compressed, {
    info: true,
    maxOutputLength: MAX_INFLATED_DIAGRAM_BYTES + 1,
  });

  if (inflated.buffer.length > MAX_INFLATED_DIAGRAM_BYTES) {
    throw new Error("compressed diagram exceeds the 64 MiB inflated-size limit");
  }

  if (inflated.engine.bytesWritten !== compressed.length) {
    throw new Error("compressed diagram has trailing deflate data");
  }

  return decodeURIComponent(inflated.buffer.toString("utf-8"));
};

const parsePage = (groups, pageNumber) => {
  const { attributes, contents } = groups;
  const { name = "" } = parseAttrs(attributes);
  const title = name || `Page-${pageNumber}`;
  const body = contents.trim();
  const model = graphModel.exec(body);

  if (model) {
    const [xml] = model;

    return { name: title, xml };
  }

  if (!body) {
    throw new Error(`diagram ${JSON.stringify(title)} has no mxGraphModel or payload`);
  }

  return { name: title, xml: inflateDiagramPayload(body) };
};

const readNestedModel = (text) => {
  const model = graphModel.exec(text);

  if (model) {
    const [xml] = model;

    return [{ name: "Document", xml }];
  }

  throw new Error("no mxGraphModel or diagram payload found");
};

export const extractModels = (xml) => {
  const trimmed = xml.trim();

  if (trimmed.startsWith("<mxGraphModel")) {
    return [{ name: "Document", xml: trimmed }];
  }

  const pages = [];
  const diagram = /<diagram\b(?<attributes>[^>]*)>(?<contents>[\s\S]*?)<\/diagram>/gu;

  for (const { groups } of xml.matchAll(diagram)) {
    pages.push(parsePage(groups, pages.length + 1));
  }

  return pages.length > 0 ? pages : readNestedModel(xml);
};
