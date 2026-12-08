// Browser build aliases for the unused file-based helpers in the Web projections.
// Do not implement these in the preview or silently allow file I/O.
function unavailable() { throw new Error('DEMO_FILE_IO_DISABLED'); }
export const createHash = unavailable;
export const existsSync = unavailable;
export const mkdirSync = unavailable;
export const readFileSync = unavailable;
export const writeFileSync = unavailable;
export const join = unavailable;
