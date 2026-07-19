import * as SQLite from 'expo-sqlite';

// Open SQLite database mutable ref
export let db: SQLite.SQLiteDatabase;

export const openDatabase = () => {
  if (!db) {
    db = SQLite.openDatabaseSync('workvault.db');
  }
};

// Immediate open attempt (falls back silently if directories are still mounting)
try {
  openDatabase();
} catch (_) {}

export interface Attachment {
  id: string;
  entryId: string;
  type: 'photo' | 'audio' | 'document';
  fileUri: string;
  fileName: string;
  mimeType?: string;
  durationSec?: number;
}

export interface WorkEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: number; // created
  lastEdited: number;
  notes: string;
  project?: string;
  aiSummary?: string;
  locationLat?: number;
  locationLng?: number;
  locationAddress?: string;
  tags: string[];
  attachments: Attachment[];
}

export interface DraftEntry {
  entryId: string;
  notes?: string;
  project?: string;
  tags?: string[];
  attachments?: Attachment[];
  lastEdited: number;
}

// Initialise Database Schema
export const initDatabase = () => {
  openDatabase();
  db.execSync(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS projects (
      name TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS tags (
      name TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      last_edited INTEGER NOT NULL,
      notes TEXT,
      project TEXT,
      ai_summary TEXT,
      location_lat REAL,
      location_lng REAL,
      location_address TEXT,
      deleted INTEGER DEFAULT 0,
      FOREIGN KEY(project) REFERENCES projects(name) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS entry_tags (
      entry_id TEXT NOT NULL,
      tag_name TEXT NOT NULL,
      PRIMARY KEY (entry_id, tag_name),
      FOREIGN KEY(entry_id) REFERENCES entries(id) ON DELETE CASCADE,
      FOREIGN KEY(tag_name) REFERENCES tags(name) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      entry_id TEXT NOT NULL,
      type TEXT NOT NULL,
      file_uri TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT,
      duration_sec INTEGER,
      FOREIGN KEY(entry_id) REFERENCES entries(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drafts (
      entry_id TEXT PRIMARY KEY,
      notes TEXT,
      project TEXT,
      tags TEXT, -- JSON array
      attachments TEXT, -- JSON array
      last_edited INTEGER NOT NULL
    );
  `);

  // Insert default projects if empty
  const projectCount = db.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM projects');
  if (projectCount && projectCount.count === 0) {
    const defaultProjects = ['ADP', 'Training', 'Testing', 'Support', 'Customer Calls', 'Meetings'];
    for (const proj of defaultProjects) {
      db.runSync('INSERT INTO projects (name) VALUES (?)', [proj]);
    }
  }

  // Migration: Add attachments column to drafts table if it doesn't exist
  try {
    db.execSync('ALTER TABLE drafts ADD COLUMN attachments TEXT;');
  } catch (_) {}

  // Migration: Add deleted column to entries table if it doesn't exist
  try {
    db.execSync('ALTER TABLE entries ADD COLUMN deleted INTEGER DEFAULT 0;');
  } catch (_) {}

  // Insert default tags if empty
  const tagCount = db.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM tags');
  if (tagCount && tagCount.count === 0) {
    const defaultTags = ['Meeting', 'Incident', 'Achievement', 'Training', 'Issue', 'Client', 'Overtime', 'Support'];
    for (const tag of defaultTags) {
      db.runSync('INSERT INTO tags (name) VALUES (?)', [tag]);
    }
  }
};

// Projects CRUD
export const getProjects = (): string[] => {
  const rows = db.getAllSync<{ name: string }>('SELECT name FROM projects ORDER BY name ASC');
  return rows.map((r) => r.name);
};

export const addProject = (name: string): boolean => {
  try {
    db.runSync('INSERT INTO projects (name) VALUES (?)', [name]);
    return true;
  } catch (e) {
    return false;
  }
};

export const deleteProject = (name: string) => {
  db.runSync('DELETE FROM projects WHERE name = ?', [name]);
};

// Tags CRUD
export const getTags = (): string[] => {
  const rows = db.getAllSync<{ name: string }>('SELECT name FROM tags ORDER BY name ASC');
  return rows.map((r) => r.name);
};

export const addTag = (name: string): boolean => {
  try {
    db.runSync('INSERT INTO tags (name) VALUES (?)', [name]);
    return true;
  } catch (e) {
    return false;
  }
};

export const deleteTag = (name: string) => {
  db.runSync('DELETE FROM tags WHERE name = ?', [name]);
};

// Map database row to WorkEntry object
const mapRowToEntry = (
  row: any,
  tags: string[],
  attachments: Attachment[]
): WorkEntry => {
  return {
    id: row.id,
    date: row.date,
    timestamp: row.timestamp,
    lastEdited: row.last_edited,
    notes: row.notes || '',
    project: row.project || undefined,
    aiSummary: row.ai_summary || undefined,
    locationLat: row.location_lat !== null ? row.location_lat : undefined,
    locationLng: row.location_lng !== null ? row.location_lng : undefined,
    locationAddress: row.location_address || undefined,
    tags,
    attachments,
  };
};

// Retrieve attachments for an entry
const getAttachmentsForEntry = (entryId: string): Attachment[] => {
  const rows = db.getAllSync<any>(
    'SELECT id, entry_id, type, file_uri, file_name, mime_type, duration_sec FROM attachments WHERE entry_id = ?',
    [entryId]
  );
  return rows.map((r) => ({
    id: r.id,
    entryId: r.entry_id,
    type: r.type as 'photo' | 'audio' | 'document',
    fileUri: r.file_uri,
    fileName: r.file_name,
    mimeType: r.mime_type || undefined,
    durationSec: r.duration_sec !== null ? r.duration_sec : undefined,
  }));
};

// Retrieve tags for an entry
const getTagsForEntry = (entryId: string): string[] => {
  const rows = db.getAllSync<{ tag_name: string }>(
    'SELECT tag_name FROM entry_tags WHERE entry_id = ?',
    [entryId]
  );
  return rows.map((r) => r.tag_name);
};

// Get single entry
export const getEntryById = (id: string): WorkEntry | null => {
  const row = db.getFirstSync<any>('SELECT * FROM entries WHERE id = ?', [id]);
  if (!row) return null;

  const tags = getTagsForEntry(id);
  const attachments = getAttachmentsForEntry(id);
  return mapRowToEntry(row, tags, attachments);
};

// Get entries for a specific date (YYYY-MM-DD)
export const getEntriesByDate = (date: string): WorkEntry[] => {
  const rows = db.getAllSync<any>(
    'SELECT * FROM entries WHERE date = ? AND deleted = 0 ORDER BY timestamp ASC',
    [date]
  );
  return rows.map((row) => {
    const tags = getTagsForEntry(row.id);
    const attachments = getAttachmentsForEntry(row.id);
    return mapRowToEntry(row, tags, attachments);
  });
};

// Get active (non-deleted) entries in the past X days
export const getEntriesInPastDays = (days: number): WorkEntry[] => {
  const cutoffTimestamp = Date.now() - days * 24 * 60 * 60 * 1000;
  const rows = db.getAllSync<any>(
    'SELECT * FROM entries WHERE timestamp >= ? AND deleted = 0 ORDER BY timestamp DESC',
    [cutoffTimestamp]
  );
  return rows.map((row) => {
    const tags = getTagsForEntry(row.id);
    const attachments = getAttachmentsForEntry(row.id);
    return mapRowToEntry(row, tags, attachments);
  });
};

// Save a WorkEntry (Insert or Replace)
export const saveEntry = (entry: WorkEntry) => {
  // Use transaction to preserve atomicity
  db.runSync(
    `INSERT OR REPLACE INTO entries (
      id, date, timestamp, last_edited, notes, project, ai_summary, location_lat, location_lng, location_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.date,
      entry.timestamp,
      entry.lastEdited,
      entry.notes,
      entry.project || null,
      entry.aiSummary || null,
      entry.locationLat !== undefined ? entry.locationLat : null,
      entry.locationLng !== undefined ? entry.locationLng : null,
      entry.locationAddress || null,
    ]
  );

  // Clear existing tags and insert new tags
  db.runSync('DELETE FROM entry_tags WHERE entry_id = ?', [entry.id]);
  for (const tag of entry.tags) {
    db.runSync('INSERT INTO entry_tags (entry_id, tag_name) VALUES (?, ?)', [entry.id, tag]);
  }

  // Clear existing attachments and insert new attachments
  db.runSync('DELETE FROM attachments WHERE entry_id = ?', [entry.id]);
  for (const att of entry.attachments) {
    db.runSync(
      `INSERT INTO attachments (
        id, entry_id, type, file_uri, file_name, mime_type, duration_sec
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        att.id,
        att.entryId,
        att.type,
        att.fileUri,
        att.fileName,
        att.mimeType || null,
        att.durationSec !== undefined ? att.durationSec : null,
      ]
    );
  }

  // Remove matching draft if saved successfully
  deleteDraft(entry.id);
};

// Soft-delete entry
export const deleteEntry = (id: string) => {
  db.runSync('UPDATE entries SET deleted = 1 WHERE id = ?', [id]);
};

// Restore soft-deleted entry
export const restoreEntry = (id: string) => {
  db.runSync('UPDATE entries SET deleted = 0 WHERE id = ?', [id]);
};

// Get all soft-deleted entries
export const getDeletedEntries = (): WorkEntry[] => {
  const rows = db.getAllSync<any>(
    'SELECT * FROM entries WHERE deleted = 1 ORDER BY timestamp DESC'
  );
  return rows.map((row) => {
    const tags = getTagsForEntry(row.id);
    const attachments = getAttachmentsForEntry(row.id);
    return mapRowToEntry(row, tags, attachments);
  });
};

// Permanently delete entry and return attachments for file cleanup
export const permanentlyDeleteEntry = (id: string): Attachment[] => {
  const attachments = getAttachmentsForEntry(id);
  db.runSync('DELETE FROM entries WHERE id = ?', [id]);
  return attachments;
};

// Rename attachment filename
export const renameAttachment = (id: string, newName: string) => {
  db.runSync('UPDATE attachments SET file_name = ? WHERE id = ?', [newName, id]);
};

// Replace attachment file details
export const replaceAttachmentFile = (
  id: string,
  newUri: string,
  newFileName: string,
  newMimeType?: string,
  newDurationSec?: number
) => {
  db.runSync(
    'UPDATE attachments SET file_uri = ?, file_name = ?, mime_type = ?, duration_sec = ? WHERE id = ?',
    [
      newUri,
      newFileName,
      newMimeType || null,
      newDurationSec !== undefined ? newDurationSec : null,
      id
    ]
  );
};

// Drafts Management
export const saveDraft = (draft: DraftEntry) => {
  db.runSync(
    'INSERT OR REPLACE INTO drafts (entry_id, notes, project, tags, attachments, last_edited) VALUES (?, ?, ?, ?, ?, ?)',
    [
      draft.entryId,
      draft.notes || null,
      draft.project || null,
      draft.tags ? JSON.stringify(draft.tags) : null,
      draft.attachments ? JSON.stringify(draft.attachments) : null,
      draft.lastEdited,
    ]
  );
};

export const getDraft = (entryId: string): DraftEntry | null => {
  const row = db.getFirstSync<any>('SELECT * FROM drafts WHERE entry_id = ?', [entryId]);
  if (!row) return null;
  return {
    entryId: row.entry_id,
    notes: row.notes || undefined,
    project: row.project || undefined,
    tags: row.tags ? JSON.parse(row.tags) : undefined,
    attachments: row.attachments ? JSON.parse(row.attachments) : undefined,
    lastEdited: row.last_edited,
  };
};

export const deleteDraft = (entryId: string) => {
  db.runSync('DELETE FROM drafts WHERE entry_id = ?', [entryId]);
};



// Global search (Notes, project, tags, summaries, attachments name)
export const searchEntries = (query: string): WorkEntry[] => {
  if (!query || query.trim() === '') return [];

  const escapedQuery = `%${query.trim()}%`;
  
  const rows = db.getAllSync<any>(
    `SELECT DISTINCT e.* FROM entries e
     LEFT JOIN entry_tags et ON e.id = et.entry_id
     LEFT JOIN attachments a ON e.id = a.entry_id
     WHERE e.deleted = 0 AND (
           e.notes LIKE ?
        OR e.project LIKE ?
        OR e.ai_summary LIKE ?
        OR et.tag_name LIKE ?
        OR a.file_name LIKE ?
        OR e.date LIKE ?
     )
     ORDER BY e.timestamp DESC`,
    [escapedQuery, escapedQuery, escapedQuery, escapedQuery, escapedQuery, escapedQuery]
  );

  return rows.map((row) => {
    const tags = getTagsForEntry(row.id);
    const attachments = getAttachmentsForEntry(row.id);
    return mapRowToEntry(row, tags, attachments);
  });
};

// Dashboard / Statistics
export interface DashboardStats {
  totalEntries: number;
  daysLogged: number;
  totalPhotos: number;
  totalAudio: number;
  totalDocs: number;
  mostActiveProject: string;
  mostUsedTag: string;
  monthlyActivity: { month: string; count: number }[];
}

export const getDashboardStats = (): DashboardStats => {
  // 1. Total work entries
  const totalEntriesRow = db.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM entries WHERE deleted = 0');
  const totalEntries = totalEntriesRow?.count || 0;

  // 2. Days logged (unique dates)
  const daysLoggedRow = db.getFirstSync<{ count: number }>('SELECT COUNT(DISTINCT date) as count FROM entries WHERE deleted = 0');
  const daysLogged = daysLoggedRow?.count || 0;

  // 3. Attachments count by type (of non-deleted entries)
  const photosCount = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM attachments a JOIN entries e ON a.entry_id = e.id WHERE a.type = "photo" AND e.deleted = 0'
  );
  const audioCount = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM attachments a JOIN entries e ON a.entry_id = e.id WHERE a.type = "audio" AND e.deleted = 0'
  );
  const docsCount = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM attachments a JOIN entries e ON a.entry_id = e.id WHERE a.type = "document" AND e.deleted = 0'
  );

  // 4. Most active project
  const activeProjRow = db.getFirstSync<{ project: string; count: number }>(
    'SELECT project, COUNT(*) as count FROM entries WHERE project IS NOT NULL AND deleted = 0 GROUP BY project ORDER BY count DESC LIMIT 1'
  );
  const mostActiveProject = activeProjRow ? `${activeProjRow.project} (${activeProjRow.count})` : 'None';

  // 5. Most used tag
  const usedTagRow = db.getFirstSync<{ tag_name: string; count: number }>(
    'SELECT tag_name, COUNT(*) as count FROM entry_tags et JOIN entries e ON et.entry_id = e.id WHERE e.deleted = 0 GROUP BY tag_name ORDER BY count DESC LIMIT 1'
  );
  const mostUsedTag = usedTagRow ? `${usedTagRow.tag_name} (${usedTagRow.count})` : 'None';

  // 6. Monthly activity chart values (last 6 months)
  const monthlyActivityRows = db.getAllSync<{ month: string; count: number }>(
    `SELECT strftime('%Y-%m', date) as month, COUNT(*) as count 
     FROM entries 
     WHERE deleted = 0
     GROUP BY month 
     ORDER BY month DESC 
     LIMIT 6`
  );

  return {
    totalEntries,
    daysLogged,
    totalPhotos: photosCount?.count || 0,
    totalAudio: audioCount?.count || 0,
    totalDocs: docsCount?.count || 0,
    mostActiveProject,
    mostUsedTag,
    monthlyActivity: monthlyActivityRows.reverse(),
  };
};

// Delete All Data
export const deleteAllData = () => {
  db.execSync(`
    DELETE FROM entry_tags;
    DELETE FROM attachments;
    DELETE FROM drafts;
    DELETE FROM entries;
  `);
};
