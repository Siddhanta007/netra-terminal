const TEXT_EXTENSIONS = new Set(['txt', 'md', 'csv', 'json', 'xml', 'yaml', 'yml', 'log']);
const MAX_FILE_CHARACTERS = 8000;
const MAX_TOTAL_CHARACTERS = 24000;

export const isImageAttachment = (file: File) => file.type.startsWith('image/');

const isReadableText = (file: File) => file.type.startsWith('text/')
  || file.type === 'application/json'
  || TEXT_EXTENSIONS.has(file.name.split('.').pop()?.toLowerCase() || '');

export async function buildAttachmentContext(files: File[], visualContext?: string | null) {
  if (!files.length && !visualContext) return '';
  const blocks: string[] = [];
  let remaining = MAX_TOTAL_CHARACTERS;

  for (const file of files) {
    if (remaining <= 0) break;
    if (isImageAttachment(file)) continue;
    if (!isReadableText(file)) {
      blocks.push(`[Attached file: ${file.name} (${file.type || 'unknown type'}, ${file.size} bytes)]`);
      continue;
    }
    try {
      const content = (await file.text()).trim().slice(0, Math.min(MAX_FILE_CHARACTERS, remaining));
      if (content) {
        blocks.push(`### Attached file: ${file.name}\n${content}`);
        remaining -= content.length;
      }
    } catch {
      blocks.push(`[Attached file could not be read: ${file.name}]`);
    }
  }

  if (visualContext) blocks.push(`### Visual analysis of attached charts\n${visualContext}`);
  else if (files.some(isImageAttachment)) blocks.push('[Chart images attached; run Visual before an agent needs their chart evidence.]');
  return blocks.join('\n\n');
}
