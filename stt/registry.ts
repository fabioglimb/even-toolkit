import type { STTProvider } from './types.js';

export async function createProvider(type: string): Promise<STTProvider> {
  switch (type) {
    case 'soniox': {
      const { SonioxProvider } = await import('./providers/soniox.js');
      return new SonioxProvider();
    }
    case 'whisper-api': {
      const { WhisperApiProvider } = await import('./providers/whisper-api.js');
      return new WhisperApiProvider();
    }
    case 'deepgram': {
      const { DeepgramProvider } = await import('./providers/deepgram.js');
      return new DeepgramProvider();
    }
    default:
      throw new Error(`Unknown STT provider: ${type}`);
  }
}
