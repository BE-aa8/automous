import { loadDictionary, type Dictionary } from '../services/dictionary/dictionary';

let dict: Dictionary | null = null;
export async function testDictionary(): Promise<Dictionary> {
  dict ??= await loadDictionary();
  return dict;
}
