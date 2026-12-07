// Speech to text for a call's voice clip (Deepgram, pre-recorded). The phone's own recogniser often hears nothing while it
// records, so the server listens to the clip itself. One key, `DEEPGRAM_API_KEY`; without it the call keeps the words the
// person types. The key never reaches the browser.
export interface Transcriber {
  /** the words in a recording, or null when none were heard */
  transcribe(audio: Buffer, type: string): Promise<string | null>;
}

const URL = 'https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&punctuate=true&language=en';

export function deepgram(key: string, fetcher: typeof fetch = fetch): Transcriber {
  return {
    async transcribe(audio, type) {
      const r = await fetcher(URL, {
        method: 'POST',
        headers: { authorization: `Token ${key}`, 'content-type': type },
        body: new Uint8Array(audio),
        signal: AbortSignal.timeout(20_000),
      });
      if (!r.ok) throw new Error(`deepgram ${r.status}`);
      const j = (await r.json()) as {
        results?: { channels?: { alternatives?: { transcript?: string }[] }[] };
      };
      const t = j.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim();
      return t ? t.slice(0, 600) : null;
    },
  };
}
