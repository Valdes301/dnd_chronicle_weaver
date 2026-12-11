declare module 'pdf-parse' {
  const pdfParse: (
    dataBuffer: Buffer | Uint8Array | ArrayBuffer,
    options?: Record<string, unknown>
  ) => Promise<{
    numpages: number;
    numrender: number;
    info: Record<string, any>;
    metadata: Record<string, any>;
    text: string;
    version: string;
  }>;
  export default pdfParse;
}
