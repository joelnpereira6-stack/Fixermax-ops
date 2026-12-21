import { File } from 'expo-file-system';
export const readFileBytes = async (uri: string): Promise<Uint8Array> => new File(uri).bytes();
