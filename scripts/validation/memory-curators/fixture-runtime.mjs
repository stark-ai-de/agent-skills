// Keep the repository harness on its supported Node version while exercising
// copied standalone scripts with an explicitly selected compatibility runtime.
export const memoryCuratorNode = process.env.MEMORY_CURATOR_NODE ?? process.execPath;
