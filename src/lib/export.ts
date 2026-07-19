import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import JSZip from 'jszip';
import { getEntriesByDate, db } from '../database/sqlite';
import { BASE_DIR, PHOTOS_DIR, AUDIO_DIR, DOCS_DIR, ensureDirExists } from './storage';

/**
 * Export a single day's entries as a styled PDF and open native share sheet
 */
export const exportDayAsPdf = async (dateStr: string): Promise<void> => {
  const entries = getEntriesByDate(dateStr);
  if (entries.length === 0) {
    throw new Error('No entries found for this date.');
  }

  // Format date for title
  const formattedDate = new Date(dateStr).toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Construct gorgeous HTML template matching WorkVault theme
  let entriesHtml = '';
  for (const entry of entries) {
    const timeStr = new Date(entry.timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });

    const tagsHtml = entry.tags
      .map((tag) => `<span class="tag">${tag}</span>`)
      .join('');

    const attachmentsList = entry.attachments
      .map((a) => `<li><strong>${a.type.toUpperCase()}:</strong> ${a.fileName}</li>`)
      .join('');

    const attachmentsSection =
      entry.attachments.length > 0
        ? `<div class="attachments">
             <h4>Evidence Attachments</h4>
             <ul>${attachmentsList}</ul>
           </div>`
        : '';

    const summarySection = entry.aiSummary
      ? `<div class="ai-summary">
           <h4>AI Summary</h4>
           <p>${entry.aiSummary}</p>
         </div>`
      : '';

    entriesHtml += `
      <div class="entry">
        <div class="entry-header">
          <span class="time">${timeStr}</span>
          ${entry.project ? `<span class="project">${entry.project}</span>` : ''}
        </div>
        <div class="tags-container">${tagsHtml}</div>
        <div class="notes-body">${entry.notes.replace(/\n/g, '<br/>')}</div>
        ${summarySection}
        ${attachmentsSection}
        ${
          entry.locationAddress
            ? `<div class="location">📍 ${entry.locationAddress}</div>`
            : ''
        }
      </div>
    `;
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>WorkVault Log - ${dateStr}</title>
        <style>
          body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            background-color: #FFFFFF;
            color: #1E293B;
            padding: 30px;
            font-size: 14px;
            line-height: 1.5;
          }
          .header {
            border-bottom: 2px solid #6366F1;
            padding-bottom: 15px;
            margin-bottom: 35px;
          }
          .header h1 {
            margin: 0;
            font-size: 26px;
            color: #0F172A;
            font-weight: 800;
          }
          .header p {
            margin: 5px 0 0 0;
            color: #64748B;
            font-size: 15px;
          }
          .entry {
            border-left: 3px solid #E2E8F0;
            padding-left: 20px;
            margin-left: 10px;
            margin-bottom: 40px;
            position: relative;
          }
          .entry::before {
            content: '';
            width: 11px;
            height: 11px;
            background-color: #6366F1;
            border-radius: 50%;
            position: absolute;
            left: -7px;
            top: 5px;
          }
          .entry-header {
            display: flex;
            align-items: center;
            margin-bottom: 8px;
          }
          .time {
            font-weight: 700;
            font-size: 16px;
            color: #4F46E5;
            margin-right: 12px;
          }
          .project {
            background-color: #EEF2F6;
            color: #334155;
            font-weight: 600;
            padding: 2px 8px;
            border-radius: 4px;
            font-size: 12px;
            text-transform: uppercase;
          }
          .tags-container {
            margin-bottom: 12px;
          }
          .tag {
            background-color: #F1F5F9;
            color: #64748B;
            font-size: 11px;
            padding: 2px 6px;
            border-radius: 4px;
            margin-right: 6px;
            display: inline-block;
          }
          .notes-body {
            color: #1E293B;
            font-size: 14px;
            margin-bottom: 15px;
            white-space: pre-line;
          }
          .ai-summary {
            background-color: #F8FAFC;
            border-radius: 6px;
            padding: 10px 15px;
            margin-bottom: 15px;
            border-left: 3px solid #8B5CF6;
          }
          .ai-summary h4 {
            margin: 0 0 5px 0;
            color: #5B21B6;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .ai-summary p {
            margin: 0;
            color: #475569;
            font-style: italic;
          }
          .attachments {
            background-color: #FAFAFA;
            border-radius: 6px;
            padding: 10px 15px;
            margin-bottom: 15px;
            border: 1px dashed #E2E8F0;
          }
          .attachments h4 {
            margin: 0 0 5px 0;
            color: #475569;
            font-size: 11px;
            text-transform: uppercase;
          }
          .attachments ul {
            margin: 0;
            padding-left: 20px;
            color: #64748B;
            font-size: 12px;
          }
          .location {
            font-size: 12px;
            color: #64748B;
            margin-top: 10px;
          }
          .footer {
            margin-top: 50px;
            text-align: center;
            font-size: 11px;
            color: #94A3B8;
            border-top: 1px solid #F1F5F9;
            padding-top: 15px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>WorkVault Daily Log</h1>
          <p>${formattedDate}</p>
        </div>
        ${entriesHtml}
        <div class="footer">
          Generated securely by WorkVault on ${new Date().toLocaleDateString()}
        </div>
      </body>
    </html>
  `;

  const { uri } = await Print.printToFileAsync({ html });
  const pdfName = `${uri.substring(0, uri.lastIndexOf('/'))}/WorkVault_Log_${dateStr}.pdf`;
  
  await FileSystem.moveAsync({ from: uri, to: pdfName });
  await Sharing.shareAsync(pdfName);
};

/**
 * Backup all data (SQLite database + attachments) as a ZIP file
 */
export const backupAllData = async (): Promise<string> => {
  const zip = new JSZip();

  // 1. Pack SQLite Database
  const dbDir = `${FileSystem.documentDirectory}SQLite/`;
  const dbPath = `${dbDir}workvault.db`;
  const dbInfo = await FileSystem.getInfoAsync(dbPath);
  if (dbInfo.exists) {
    const dbBase64 = await FileSystem.readAsStringAsync(dbPath, {
      encoding: FileSystem.EncodingType.Base64,
    });
    zip.file('workvault.db', dbBase64, { base64: true });
  }

  // 2. Generate and Pack Human-Readable timeline.md
  let mdContent = `# WorkVault - Executive Timeline Report\n`;
  mdContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
  mdContent += `This timeline backup compiles all your historical work logs, projects, and tag classifications.\n\n`;

  const entriesRows = db.getAllSync<any>(
    'SELECT * FROM entries WHERE deleted = 0 ORDER BY timestamp DESC'
  );

  if (entriesRows.length === 0) {
    mdContent += `*No work logs found in database.*\n`;
  } else {
    for (const row of entriesRows) {
      // Fetch tags
      const tagRows = db.getAllSync<{ tag_name: string }>(
        'SELECT tag_name FROM entry_tags WHERE entry_id = ?',
        [row.id]
      );
      const tags = tagRows.map((t) => t.tag_name);

      // Fetch attachments
      const attRows = db.getAllSync<{ type: string; file_name: string }>(
        'SELECT type, file_name FROM attachments WHERE entry_id = ?',
        [row.id]
      );
      const attachmentsList = attRows.map((a) => `${a.type.toUpperCase()} (${a.file_name})`);

      mdContent += `## 📅 Date: ${row.date} | 🕒 Logged: ${new Date(row.timestamp).toLocaleTimeString()}\n`;
      if (row.project) mdContent += `*   **Project:** ${row.project}\n`;
      if (tags.length > 0) mdContent += `*   **Tags:** ${tags.join(', ')}\n`;
      if (row.location_address) mdContent += `*   **Location:** 📍 ${row.location_address}\n`;
      if (row.last_edited > row.timestamp + 5000) {
        mdContent += `*   **Last Edited:** ${new Date(row.last_edited).toLocaleString()}\n`;
      }
      mdContent += `\n### 📝 Notes\n${row.notes || '*No notes text entered.*'}\n\n`;
      
      if (row.ai_summary) {
        mdContent += `### 🤖 AI Executive Summary\n> ${row.ai_summary}\n\n`;
      }

      if (attachmentsList.length > 0) {
        mdContent += `### 📎 Attachments\n${attachmentsList.map((att) => `*   ${att}`).join('\n')}\n\n`;
      }
      
      mdContent += `---\n\n`;
    }
  }

  zip.file('timeline.md', mdContent);

  // Helper to zip a directory
  const zipDirectory = async (dirPath: string, zipFolder: JSZip) => {
    const info = await FileSystem.getInfoAsync(dirPath);
    if (!info.exists) return;

    const files = await FileSystem.readDirectoryAsync(dirPath);
    for (const file of files) {
      const filePath = `${dirPath}${file}`;
      const fInfo = await FileSystem.getInfoAsync(filePath);
      if (fInfo.exists && !fInfo.isDirectory) {
        const fileBase64 = await FileSystem.readAsStringAsync(filePath, {
          encoding: FileSystem.EncodingType.Base64,
        });
        zipFolder.file(file, fileBase64, { base64: true });
      }
    }
  };

  // 3. Pack Photos, Audio, Documents folders
  const photosZip = zip.folder('Photos');
  if (photosZip) await zipDirectory(PHOTOS_DIR, photosZip);

  const audioZip = zip.folder('Audio');
  if (audioZip) await zipDirectory(AUDIO_DIR, audioZip);

  const docsZip = zip.folder('Documents');
  if (docsZip) await zipDirectory(DOCS_DIR, docsZip);

  // 3. Generate ZIP output
  const zipBase64 = await zip.generateAsync({ type: 'base64' });

  // 4. Save ZIP to backups directory
  const backupDir = `${BASE_DIR}Backups/`;
  await ensureDirExists(backupDir);
  
  const timestamp = Date.now();
  const zipFileName = `WorkVault_Backup_${timestamp}.zip`;
  const zipUri = `${backupDir}${zipFileName}`;

  await FileSystem.writeAsStringAsync(zipUri, zipBase64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  // 5. Open Native share sheet
  await Sharing.shareAsync(zipUri);

  return zipFileName;
};

/**
 * Restore data from a selected ZIP backup file
 */
export const restoreDataFromZip = async (backupFileUri: string): Promise<void> => {
  // Read backup file as base64
  const zipBase64 = await FileSystem.readAsStringAsync(backupFileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  // Unpack ZIP
  const zip = await JSZip.loadAsync(zipBase64, { base64: true });

  // 1. Restore SQLite Database
  const dbFile = zip.file('workvault.db');
  if (dbFile) {
    // Before overwriting database, close it if open
    // Note: SQLite connections are open. Overwriting the file on Android/iOS replaces the backing DB file.
    const dbBase64 = await dbFile.async('base64');
    const dbDir = `${FileSystem.documentDirectory}SQLite/`;
    await ensureDirExists(dbDir);
    const dbPath = `${dbDir}workvault.db`;
    
    // Copy/overwrite database
    await FileSystem.writeAsStringAsync(dbPath, dbBase64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } else {
    throw new Error('Invalid backup file. Could not locate database.');
  }

  // 2. Restore attachments folders
  const extractFolder = async (folderName: string, destDir: string) => {
    await ensureDirExists(destDir);
    const folder = zip.folder(folderName);
    if (!folder) return;

    const fileKeys: string[] = [];
    folder.forEach((relativePath) => {
      if (relativePath && !relativePath.endsWith('/')) {
        fileKeys.push(relativePath);
      }
    });

    for (const relativePath of fileKeys) {
      const file = folder.file(relativePath);
      if (file) {
        const fileBase64 = await file.async('base64');
        const fileDestUri = `${destDir}${relativePath}`;
        await FileSystem.writeAsStringAsync(fileDestUri, fileBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });
      }
    }
  };

  await extractFolder('Photos', PHOTOS_DIR);
  await extractFolder('Audio', AUDIO_DIR);
  await extractFolder('Documents', DOCS_DIR);
};
