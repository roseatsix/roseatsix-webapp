import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

type Detected = { rawValue: string; format: string };
interface Detector { detect(src: ImageBitmapSource): Promise<Detected[]> }

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code', 'data_matrix'];
let detector: Promise<Detector> | null = null;

/** The platform BarcodeDetector when it reads these formats, else zxing-wasm served from this site. */
export function getDetector(): Promise<Detector> {
  detector ??= (async () => {
    const Native = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
    if (Native) {
      const ok = await Native.getSupportedFormats().catch(() => [] as string[]);
      if (ok.includes('ean_13') && ok.includes('qr_code')) return new Native({ formats: FORMATS.filter((f) => ok.includes(f)) });
    }
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? new URL(wasmUrl, location.href).href : prefix + path) } });
    return new BarcodeDetector({ formats: FORMATS as never[] }) as unknown as Detector;
  })();
  return detector;
}
