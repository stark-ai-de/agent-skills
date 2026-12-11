export const validateReceiptAsset = function validateReceiptAsset(text, context) {
  const { rel, fail, evidenceStageContract, evidenceStatusContract } = context;

  for (const [label, contract] of [
    ["evidence-stage", evidenceStageContract],
    ["status", evidenceStatusContract],
    ["environment", "Environment:"],
    ["observation/result", "Observation / result:"],
  ]) {
    const count = text.split(contract).length - 1;

    if (count !== 1) {
      fail(`${rel}: receipt asset must contain exactly one ${label} contract; found ${count}`);
    }
  }

  if (text.includes("deployed/Preview")) {
    fail(`${rel}: Preview is an Environment value, not an AC-ADR-004 evidence stage`);
  }

  for (const column of ["Stage", "Environment", "Status", "Observation/result"]) {
    if (!new RegExp(`\\|\\s*${column.replace("/", "\\/")}\\s*\\|`, "u").test(text)) {
      fail(`${rel}: receipt table must expose the ${column} column`);
    }
  }
};
