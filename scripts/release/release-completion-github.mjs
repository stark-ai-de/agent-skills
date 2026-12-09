import { execFileSync } from "node:child_process";
import process from "node:process";

const defaultExecute = function defaultExecute(command, args, { binary = false } = {}) {
  return execFileSync(command, args, {
    cwd: process.cwd(),
    encoding: binary ? null : "utf-8",
    maxBuffer: 128 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
};

const getArguments = (endpoint, paginate, binary) => {
  const args = ["api", "--method", "GET"];

  if (paginate) {
    args.push("--paginate", "--slurp");
  }

  if (binary) {
    args.push("-H", "Accept: application/octet-stream");
  }

  args.push(endpoint);

  return args;
};

export const createGithubReadTransport = (execute = defaultExecute) => {
  const request = (endpoint, options = {}) => {
    const { binary = false, paginate = false } = options;
    const args = getArguments(endpoint, paginate, binary);

    try {
      return execute("gh", args, { binary });
    } catch (error) {
      const stderr = error.stderr?.toString("utf-8") ?? "";

      throw new Error(`GitHub GET ${endpoint} failed: ${stderr.trim() || error.message}`, {
        cause: error,
      });
    }
  };

  return {
    getJson(endpoint, options = {}) {
      const output = request(endpoint, options);

      try {
        return JSON.parse(output.toString("utf-8"));
      } catch (error) {
        throw new Error(`GitHub GET ${endpoint} returned invalid JSON: ${error.message}`, {
          cause: error,
        });
      }
    },
    getBytes(endpoint) {
      const output = request(endpoint, { binary: true });

      return Buffer.isBuffer(output) ? output : Buffer.from(output);
    },
  };
};
