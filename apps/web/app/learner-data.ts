import type { LearnerPreferences } from "@prereq/engine";
import type { PracticeRow } from "@prereq/shared";
export type LearnerData = {
  trackingSince?: string;
  preferences?: LearnerPreferences;
  rows: PracticeRow[];
  assistance: Record<string, "solo" | "hint" | "editorial">;
  answers: Record<string, number>;
};
export const emptyLearner = (): LearnerData => ({
  rows: [],
  assistance: {},
  answers: {},
});
export async function learnerStore(
  key: string,
  update?: (state: LearnerData) => LearnerData,
): Promise<LearnerData> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("prereq-learners", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("profiles");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  return new Promise((resolve, reject) => {
    const tx = db.transaction("profiles", update ? "readwrite" : "readonly");
    const store = tx.objectStore("profiles");
    const req = store.get(key);
    let result: LearnerData;
    req.onsuccess = () => {
      result = req.result ?? emptyLearner();
      if (update) {
        result = update(result);
        store.put(result, key);
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(result);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? Error("Could not save this profile on this device."));
    };
  });
}
