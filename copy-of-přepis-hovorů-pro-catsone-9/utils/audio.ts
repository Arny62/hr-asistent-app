
import { Blob } from '@google/genai';

// Encodes raw audio bytes into a Base64 string.
export function encode(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Creates a Gemini API-compatible Blob from raw audio data (Float32Array).
export function createAudioBlob(data: Float32Array): Blob {
  const l = data.length;
  // Convert Float32 to Int16, as required for PCM audio.
  const int16 = new Int16Array(l);
  // Fix: Following the Gemini API documentation for audio data encoding.
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    // The Gemini Live API requires this specific MIME type for audio input.
    mimeType: 'audio/pcm;rate=16000',
  };
}

/**
 * Concatenates audio chunks and creates a Gemini API-compatible Part for multimodal requests.
 * @param chunks An array of Float32Array audio chunks.
 * @returns An object suitable for the 'parts' array in a generateContent request.
 */
export function createFullAudioPart(chunks: Float32Array[]): { inlineData: { mimeType: string; data: string } } {
    if (chunks.length === 0) {
        throw new Error("No audio chunks to process.");
    }

    // Calculate total length for the new buffer
    const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
    
    // Create a new array and copy all chunks into it
    const concatenated = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
        concatenated.set(chunk, offset);
        offset += chunk.length;
    }

    // Convert the complete Float32 audio data to Int16 PCM
    const int16 = new Int16Array(concatenated.length);
    for (let i = 0; i < concatenated.length; i++) {
        int16[i] = concatenated[i] * 32768;
    }

    return {
        inlineData: {
            mimeType: 'audio/pcm;rate=16000',
            data: encode(new Uint8Array(int16.buffer)),
        }
    };
}
