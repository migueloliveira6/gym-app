import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * The file side of the backup: write a text file and open the share sheet, or let the person
 * pick a file and read it. Kept apart from backup.ts so that stays plain data and SQL.
 */

/** Writes `content` to a file in the cache and opens the system share sheet for it. */
export async function shareTextFile(name: string, content: string, mimeType: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing_unavailable');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Lets the person pick one file and returns its text, or null if they cancelled. */
export async function pickTextFile(): Promise<string | null> {
  // Any type: a backup that went through another app may come back as text/plain or octet-stream.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (result.canceled || result.assets.length === 0) return null;
  return new File(result.assets[0].uri).text();
}
