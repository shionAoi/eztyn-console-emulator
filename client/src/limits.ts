import limits from './limits.json';

// limits.json is recorded from a real aws-emulator by `npm run probe:limits`.
const operations: Record<string, string[]> = limits.operations;
const options: Record<string, Record<string, string> | undefined> = limits.options;

export const operationLimit = (service: string, operation: string) =>
  operations[service]?.includes(operation) ? `aws-emulator does not implement ${operation}.` : undefined;
/** Reasons by value, for the options of one request field that aws-emulator refuses or cannot run. */
export const optionLimits = (service: string, operation: string, field: string) => options[`${service}/${operation}/${field}`] ?? {};
