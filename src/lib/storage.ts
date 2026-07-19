import * as FileSystem from 'expo-file-system/legacy';

// Base directory path for WorkVault files
export const BASE_DIR = `${FileSystem.documentDirectory}WorkVault/`;
export const PHOTOS_DIR = `${BASE_DIR}Photos/`;
export const AUDIO_DIR = `${BASE_DIR}Audio/`;
export const DOCS_DIR = `${BASE_DIR}Documents/`;
export const BACKUPS_DIR = `${BASE_DIR}Backups/`;
export const SQLITE_DIR = `${FileSystem.documentDirectory}SQLite/`;

// Ensure directory structure exists
export const ensureDirExists = async (dirPath: string) => {
  const dirInfo = await FileSystem.getInfoAsync(dirPath);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dirPath, { intermediates: true });
  }
};

export const initDirectories = async () => {
  await ensureDirExists(SQLITE_DIR);
  await ensureDirExists(PHOTOS_DIR);
  await ensureDirExists(AUDIO_DIR);
  await ensureDirExists(DOCS_DIR);
  await ensureDirExists(BACKUPS_DIR);
};

// Generate file paths
export const getPhotoPath = (fileName: string) => `${PHOTOS_DIR}${fileName}`;
export const getAudioPath = (fileName: string) => `${AUDIO_DIR}${fileName}`;
export const getDocPath = (fileName: string) => `${DOCS_DIR}${fileName}`;

// Copy file to local WorkVault store
export const saveFileLocally = async (
  tempUri: string,
  type: 'photo' | 'audio' | 'document',
  originalName?: string
): Promise<{ fileUri: string; fileName: string }> => {
  await initDirectories();
  const timestamp = Date.now();
  let extension = '';
  let customName = originalName || '';

  if (type === 'photo') {
    extension = 'jpg';
    if (!customName) customName = `WV_IMG_${timestamp}.${extension}`;
  } else if (type === 'audio') {
    extension = 'm4a';
    if (!customName) customName = `WV_REC_${timestamp}.${extension}`;
  } else {
    // Determine extension from original file name
    const parts = customName.split('.');
    extension = parts.length > 1 ? parts.pop() || '' : '';
    if (!customName) {
      customName = `WV_DOC_${timestamp}${extension ? '.' + extension : ''}`;
    }
  }

  // Clean filename to prevent illegal paths
  const cleanName = customName.replace(/[^a-zA-Z0-9_.-]/g, '_');
  let destDir = DOCS_DIR;
  if (type === 'photo') destDir = PHOTOS_DIR;
  if (type === 'audio') destDir = AUDIO_DIR;

  const destUri = `${destDir}${cleanName}`;
  await FileSystem.copyAsync({
    from: tempUri,
    to: destUri,
  });

  return { fileUri: destUri, fileName: cleanName };
};

// Safely delete a file
export const deleteFile = async (fileUri: string): Promise<boolean> => {
  try {
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (fileInfo.exists) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true });
      return true;
    }
    return false;
  } catch (e) {
    console.error('Failed to delete file: ', fileUri, e);
    return false;
  }
};

// Safely rename a file
export const renameFile = async (
  oldUri: string,
  newFileName: string,
  type: 'photo' | 'audio' | 'document'
): Promise<string> => {
  let destDir = DOCS_DIR;
  if (type === 'photo') destDir = PHOTOS_DIR;
  if (type === 'audio') destDir = AUDIO_DIR;

  const cleanName = newFileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const newUri = `${destDir}${cleanName}`;

  if (oldUri !== newUri) {
    await FileSystem.moveAsync({
      from: oldUri,
      to: newUri,
    });
  }
  return newUri;
};

// Calculate size of a directory
const getDirSize = async (dirPath: string): Promise<number> => {
  try {
    const info = await FileSystem.getInfoAsync(dirPath);
    if (!info.exists) return 0;

    const files = await FileSystem.readDirectoryAsync(dirPath);
    let size = 0;
    for (const file of files) {
      const fileInfo = await FileSystem.getInfoAsync(`${dirPath}${file}`);
      if (fileInfo.exists && !fileInfo.isDirectory) {
        size += (fileInfo as any).size ?? 0; // safe cast for FS type compatibility
      }
    }
    return size;
  } catch (e) {
    return 0;
  }
};

export interface StorageInfo {
  photosSize: number; // in bytes
  audioSize: number;
  docsSize: number;
  databaseSize: number;
  totalSize: number;
}

// Get storage metrics for the app
export const getStorageInfo = async (): Promise<StorageInfo> => {
  const pSize = await getDirSize(PHOTOS_DIR);
  const aSize = await getDirSize(AUDIO_DIR);
  const dSize = await getDirSize(DOCS_DIR);

  // Database size check (usually in SQLite folder)
  let dbSize = 0;
  try {
    const dbDir = `${FileSystem.documentDirectory}SQLite/`;
    const dbPath = `${dbDir}workvault.db`;
    const dbInfo = await FileSystem.getInfoAsync(dbPath);
    if (dbInfo.exists) {
      dbSize = (dbInfo as any).size ?? 0; // safe cast for FS type compatibility
    }
  } catch (e) {
    // Ignore
  }

  return {
    photosSize: pSize,
    audioSize: aSize,
    docsSize: dSize,
    databaseSize: dbSize,
    totalSize: pSize + aSize + dSize + dbSize,
  };
};

// Formats size bytes into human readable string
export const formatBytes = (bytes: number, decimals = 2) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};
