export const openingFence = function openingFence(content) {
  const opening = content.match(/^ {0,3}(?<fence>`{3,}|~{3,})(?<info>.*)$/u);

  return opening && !(opening[1][0] === "`" && opening[2].includes("`")) ? opening : null;
};

export const closeFence = function closeFence(line, fence, ranges) {
  const closing = new RegExp(`^ {0,3}${fence.character}{${fence.length},}[ \\t]*$`, "u");

  if (!closing.test(line.content)) {
    return fence;
  }

  ranges.push([fence.start, line.end]);

  return null;
};
