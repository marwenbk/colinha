const SOURCES = ['guide', 'share', 'qr', 'whatsapp', 'editorial', 'pix-tool'] as const;

export type AcquisitionSource = (typeof SOURCES)[number];
export const ACQUISITION_HEADER = 'X-Colinha-Source';

export function acquisitionSource(value: string | null): AcquisitionSource | undefined {
  return SOURCES.find((source) => source === value);
}
