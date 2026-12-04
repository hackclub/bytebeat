export const MODES = ['bytebeat', 'signed', 'floatbeat'] as const;
export type Mode = (typeof MODES)[number];
export const RATES = [8000, 11025, 16000, 22050, 32000, 44100, 48000] as const;
export const isUnnamed = (title: string) => ['', 'untitled'].includes(title.trim().toLowerCase());
export const UNNAMED_MESSAGE = 'give your project a name first!';
export const MIN_DESCRIPTION = 50;
export const SHORT_DESCRIPTION_MESSAGE = `describe your song in at least ${MIN_DESCRIPTION} characters first!`;
