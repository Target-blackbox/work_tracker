import { Attachment, WorkEntry } from '../database/sqlite';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Generate a summary for a work entry.
 * If a Gemini API Key is provided, calls Gemini.
 * Otherwise, generates a clean local metadata-based summary.
 */
export const generateSummary = async (
  notes: string,
  project?: string,
  tags: string[] = [],
  attachments: Attachment[] = [],
  geminiApiKey?: string,
  throwOnError: boolean = false
): Promise<string> => {
  if (geminiApiKey && geminiApiKey.trim() !== '') {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500); // 3.5s timeout

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey.trim()}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Analyze the following work entry details and write a concise, professional executive summary (1-2 sentences maximum). Keep it clear and action-oriented.
                    
Project: ${project || 'None'}
Tags: ${tags.join(', ') || 'None'}
Attachments: ${
                      attachments.length > 0
                        ? attachments.map((a) => `${a.type} (${a.fileName})`).join(', ')
                        : 'None'
                    }

Notes:
${notes || 'None'}`,
                  },
                ],
              },
            ],
            generationConfig: {
              maxOutputTokens: 100,
              temperature: 0.4,
            },
          }),
        }
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errMsg = `Status ${response.status}`;
        try {
          const errData = await response.json();
          if (errData?.error?.message) {
            errMsg = errData.error.message;
          }
        } catch (_) {}
        throw new Error(errMsg);
      }

      const data = await response.json();
      const summaryText = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (summaryText && summaryText.trim() !== '') {
        return summaryText.trim();
      }
    } catch (e) {
      console.warn('Failed to generate summary using Gemini API: ', e);
      if (throwOnError) {
        throw e;
      }
      // Fall through to local generation with a warning banner prefix in the database
      return `[Offline Fallback] ${generateLocalSummary(notes, project, tags, attachments)}`;
    }
  }

  return generateLocalSummary(notes, project, tags, attachments);
};

// Generates a nice, structured local summary for offline usage
const generateLocalSummary = (
  notes: string,
  project?: string,
  tags: string[] = [],
  attachments: Attachment[] = []
): string => {
  const noteSnippet = notes.length > 120 ? `${notes.slice(0, 117)}...` : notes;
  const projectPart = project ? `[${project}]` : '';
  
  const tagList = tags.length > 0 ? `Tags: ${tags.slice(0, 3).join(', ')}` : '';
  
  const photoCount = attachments.filter((a) => a.type === 'photo').length;
  const audioCount = attachments.filter((a) => a.type === 'audio').length;
  const docCount = attachments.filter((a) => a.type === 'document').length;
  
  const attParts: string[] = [];
  if (photoCount > 0) attParts.push(`${photoCount} photo${photoCount > 1 ? 's' : ''}`);
  if (audioCount > 0) attParts.push(`${audioCount} recording${audioCount > 1 ? 's' : ''}`);
  if (docCount > 0) attParts.push(`${docCount} document${docCount > 1 ? 's' : ''}`);
  
  const attPart = attParts.length > 0 ? `| +${attParts.join(', ')}` : '';
  const metaParts = [projectPart, tagList, attPart].filter((p) => p !== '').join(' ');

  return `${metaParts ? metaParts + '\n' : ''}${noteSnippet || '[No notes written]'}`;
};

/**
 * Transcribe an audio file using Gemini API.
 */
export const transcribeAudio = async (
  fileUri: string,
  mimeType: string,
  geminiApiKey: string
): Promise<string> => {
  if (!geminiApiKey || geminiApiKey.trim() === '') {
    throw new Error('Please configure your Gemini API Key in Settings first.');
  }

  try {
    const base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey.trim()}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Please transcribe the following audio recording accurately. Return only the transcription text, with no extra conversational remarks.',
                },
                {
                  inlineData: {
                    mimeType: mimeType || 'audio/m4a',
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
          },
        }),
      }
    );

    if (!response.ok) {
      let errMsg = `Status ${response.status}`;
      try {
        const errData = await response.json();
        if (errData?.error?.message) {
          errMsg = errData.error.message;
        }
      } catch (_) {}
      throw new Error(errMsg);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) return text.trim();
    throw new Error('No transcription returned by AI.');
  } catch (e: any) {
    console.error('Audio transcription error:', e);
    throw new Error(e.message || 'Failed to transcribe audio.');
  }
};

/**
 * Perform OCR on an image file using Gemini API.
 */
export const performOCR = async (
  fileUri: string,
  mimeType: string,
  geminiApiKey: string
): Promise<string> => {
  if (!geminiApiKey || geminiApiKey.trim() === '') {
    throw new Error('Please configure your Gemini API Key in Settings first.');
  }

  try {
    const base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey.trim()}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Analyze the text in this image. Perform OCR and extract all readable text. Maintain layout spacing/paragraphs if possible. Return ONLY the extracted text, with no extra commentary.',
                },
                {
                  inlineData: {
                    mimeType: mimeType || 'image/jpeg',
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
          },
        }),
      }
    );

    if (!response.ok) {
      let errMsg = `Status ${response.status}`;
      try {
        const errData = await response.json();
        if (errData?.error?.message) {
          errMsg = errData.error.message;
        }
      } catch (_) {}
      throw new Error(errMsg);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) return text.trim();
    throw new Error('No text detected in this image.');
  } catch (e: any) {
    console.error('OCR error:', e);
    throw new Error(e.message || 'Failed to extract text from image.');
  }
};

/**
 * Generate weekly or monthly summaries based on a list of entries.
 */
export const generateWeeklyMonthlySummary = async (
  entries: WorkEntry[],
  periodName: 'Week' | 'Month',
  geminiApiKey?: string
): Promise<string> => {
  if (entries.length === 0) {
    return 'No work entries found in this period to summarize.';
  }

  const entriesDetails = entries
    .map((e, index) => {
      return `[Entry #${index + 1}] Date: ${e.date}
Project: ${e.project || 'None'}
Tags: ${e.tags.join(', ') || 'None'}
Notes: ${e.notes || 'None'}
AI Summary: ${e.aiSummary || 'None'}
---`;
    })
    .join('\n\n');

  if (geminiApiKey && geminiApiKey.trim() !== '') {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey.trim()}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are an expert career and productivity assistant. Synthesize the following work entries for this past ${periodName}.
Compile a high-level executive report in Markdown format.

Include these sections:
1. 📈 **Executive Highlights** (Summary of main accomplishments and milestones)
2. 🗂️ **Project Breakdown & Effort** (Brief breakdown of achievements per project)
3. 🏷️ **Category & Focus Areas** (Synthesis of recurring themes, tasks, and tags)
4. 🚀 **Next Steps & Recommendations** (Key action items to follow up next period)

Be professional, concise, and impact-oriented. Here are the entries:

${entriesDetails}`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.6,
            },
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`API Status ${response.status}`);
      }

      const data = await response.json();
      const reportText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reportText) return reportText.trim();
    } catch (e) {
      console.warn(`Failed to generate ${periodName} summary using Gemini:`, e);
    }
  }

  // Local Offline Fallback
  const totalLogs = entries.length;
  const projectCounts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  let totalAttachments = 0;

  for (const e of entries) {
    if (e.project) {
      projectCounts[e.project] = (projectCounts[e.project] || 0) + 1;
    }
    for (const t of e.tags) {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    }
    totalAttachments += e.attachments.length;
  }

  const topProjects = Object.entries(projectCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => `* **${name}**: ${count} logs`)
    .join('\n');

  const topTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => `* **${name}**: ${count} occurrences`)
    .join('\n');

  return `## 📈 **Executive Highlights (Offline Fallback)**
Summarized offline due to missing or invalid Gemini API Key.
*   **Total Activities Logged:** ${totalLogs} entries
*   **Multimedia Evidence Captured:** ${totalAttachments} attachments

## 🗂️ **Project Effort Breakdown**
${topProjects || '* No projects assigned to logs.'}

## 🏷️ **Focus Areas & Tags**
${topTags || '* No tags applied to logs.'}

## 🚀 **Next Steps**
*   Continue logging entries daily.
*   Configure a Google Gemini API Key in Settings to enable smart executive summaries.`;
};
