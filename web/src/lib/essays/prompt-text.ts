/**
 * Library assignments store their source details inside `prompt_text`
 * (see `assign_college_prompts`): an optional "Prompt summary" note first, then
 * the question, then an "Entry year / Character limit / Official source" footer.
 * Screens that already show the source and limits separately use this to
 * display only the question. Any other prompt is returned unchanged.
 */
const SUMMARY_NOTE =
  "Prompt summary — check the official wording before writing.";
const SOURCE_FOOTER =
  /\n\nEntry year: \d{4}(?:\nCharacter limit: \d+)?\nOfficial source: https:\/\/\S+\s*$/;

export function promptQuestionText(
  promptText: string | null | undefined,
): string {
  if (!promptText) return "";
  if (!SOURCE_FOOTER.test(promptText)) return promptText.trim();
  let text = promptText.replace(SOURCE_FOOTER, "");
  if (text.startsWith(SUMMARY_NOTE)) text = text.slice(SUMMARY_NOTE.length);
  return text.trim();
}
