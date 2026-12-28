import * as T from "three";

export const plate = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Missing 2D context");
  }

  const map = new T.CanvasTexture(canvas);
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;

  return { ctx, map };
};

export const typeSheet = () => {
  const { ctx, map } = plate(384, 32);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  ctx.font = "bold 27px monospace";
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const glyphs = " .:;=+^*/?#%ZX8@";

  for (let i = 0; i < glyphs.length; i += 1) {
    ctx.fillText(glyphs[i], i * 24 + 12, 16);
  }

  return map;
};
