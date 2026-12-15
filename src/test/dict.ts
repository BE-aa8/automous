import { loadFullDictionary, type Dictionary } from '../services/dictionary/dictionary';

let dict: Dictionary | null = null;
export async function testDictionary(): Promise<Dictionary> {
  dict ??= await loadFullDictionary();
  return dict;
}
