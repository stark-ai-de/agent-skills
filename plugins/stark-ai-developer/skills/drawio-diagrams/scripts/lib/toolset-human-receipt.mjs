const availableVersion = (version) => version || "available";
const commandLabel = (candidate) => candidate?.command || "not found";

const agentBrowserLabel = ({ available, version }) =>
  available ? availableVersion(version) : "unavailable";

const nodeLabel = (node) => {
  if (node.supported) {
    return availableVersion(node.version);
  }

  if (node.status === "indeterminate") {
    return "indeterminate";
  }

  return node.available ? "unsupported (<18)" : "unavailable";
};

export const humanReceipt = function humanReceipt(report) {
  const { python } = report.runtime;
  const { node } = report.runtime;

  const lines = [
    "sanitized capability receipt:",
    `platform: ${report.platform.nodePlatform}/${report.platform.arch}${report.platform.wsl ? " (WSL)" : ""}`,
    `python3: ${python.status === "available" ? availableVersion(python.version) : python.status}`,
    `node: ${nodeLabel(node)}`,
    `draw.io: ${commandLabel(report.drawio.selected)} (version probe: --version)`,
    `transactional renderer: ${report.drawio.transactional.available ? "available" : "unavailable"}`,
    `raw/manual candidates: ${report.drawio.raw.candidates.length || "none"}`,
    `browser: ${commandLabel(report.browser.selected)}`,
    `agent-browser: ${agentBrowserLabel(report.agentBrowser)}`,
    `MCP hosted preview: ${report.mcp.hosted.configured ? "configured (approval required)" : "not configured"}`,
    `package manager: ${report.packageManagers.active || "not detected"}`,
    `Nix proposal: ${report.nixProposal.userProfile.command} (proposal only)`,
  ];

  return lines.join("\n");
};
