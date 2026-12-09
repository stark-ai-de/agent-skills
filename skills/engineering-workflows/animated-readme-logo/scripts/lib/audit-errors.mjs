export const auditFailure = function auditFailure(message, code = "INVALID_INPUT") {
  const error = new Error(message);
  error.auditSafe = true;
  error.auditCode = code;

  return error;
};

export const publicErrorMessage = function publicErrorMessage(error, fallback) {
  if (error?.auditSafe) {
    return error.message;
  }

  const code = /^[A-Z0-9_]+$/u.test(error?.code || "") ? error.code : "IO_ERROR";

  return `${fallback} [${code}]`;
};
