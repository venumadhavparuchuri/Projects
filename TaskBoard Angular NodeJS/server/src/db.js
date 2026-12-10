import fs from 'node:fs';
import path from 'node:path';

const EMPTY = { users: [], boards: [], columns: [], cards: [] };

/**
 * Tiny JSON-file store. Everything lives in memory and is written back to disk
 * after each change (write to a temp file, then rename, so a crash can't leave
 * a half-written database). Pass no file path to get a purely in-memory store,
 * which is what the tests use.
 */
export function createStore(filePath) {
  let data = structuredClone(EMPTY);

  if (filePath && fs.existsSync(filePath)) {
    data = { ...structuredClone(EMPTY), ...JSON.parse(fs.readFileSync(filePath, 'utf8')) };
  }

  function save() {
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, filePath);
  }

  return {
    get data() {
      return data;
    },
    save,
  };
}
