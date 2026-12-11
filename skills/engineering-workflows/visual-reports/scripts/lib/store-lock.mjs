// SPDX-License-Identifier: Apache-2.0
import { mkdir } from "node:fs/promises";

export const acquireStoreLock = async (lock) => {
  try {
    await mkdir(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error(
        `Report store is locked: ${lock}. Inspect the owning process before manual recovery; lock is never stolen.`,
        { cause: error },
      );
    }

    throw error;
  }
};
