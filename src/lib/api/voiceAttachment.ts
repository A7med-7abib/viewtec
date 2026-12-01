export async function syncVoiceTranscriptToSavedRecord(params: {
  recordId: string;
  transcript: string;
  transcriptionId: string | null;
  fetchRecord?: (id: string) => Promise<{ data?: Record<string, unknown> }>;
  extractText?: (data: Record<string, unknown>) => string;
  updateRecord: (
    id: string,
    transcript: string,
    transcriptionId: string | null
  ) => Promise<unknown>;
  applyLocalUpdate: (id: string, finalText: string) => void;
}): Promise<void> {
  const {
    recordId,
    transcript,
    transcriptionId,
    fetchRecord,
    extractText,
    updateRecord,
    applyLocalUpdate,
  } = params;

  if (!recordId || !transcript) return;

  try {
    if (fetchRecord && extractText && transcriptionId) {
      const latest = await fetchRecord(recordId);
      const serverText = latest?.data ? extractText(latest.data).trim() : "";
      if (serverText) {
        applyLocalUpdate(recordId, serverText);
        return;
      }
    }
    await updateRecord(recordId, transcript, transcriptionId);
    applyLocalUpdate(recordId, transcript);
  } catch {
    // Still show transcript locally if update fails transiently
    applyLocalUpdate(recordId, transcript);
  }
}
