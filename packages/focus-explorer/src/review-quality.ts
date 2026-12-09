export const checks = ["task", "format", "evidence"] as const;

export type Check = (typeof checks)[number];

export type Grades = Partial<Record<Check, boolean>>;

export const eligible = (grades: Grades) => checks.every((check) => grades[check] === true);

export const complete = (grades: Grades) => checks.every((check) => grades[check] !== undefined);
