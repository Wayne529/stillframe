export const RAW_EXTENSIONS = [
  '.dng',
  '.arw',
  '.cr2',
  '.cr3',
  '.crw',
  '.nef',
  '.nrw',
  '.raf',
  '.orf',
  '.rw2',
  '.pef',
  '.srw',
  '.rwl',
  '.3fr',
  '.iiq',
  '.erf',
  '.mrw',
  '.kdc',
  '.dcr',
  '.x3f',
  '.gpr',
] as const;

export const PHOTO_ACCEPT = `image/jpeg,image/png,image/webp,${RAW_EXTENSIONS.join(',')}`;

export function isRawFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return RAW_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.slice(start, end));
}

export function hasRawHeader(header: Uint8Array): boolean {
  if (header.length < 12) return false;
  const b0 = header[0],
    b1 = header[1],
    b2 = header[2],
    b3 = header[3];
  // Standard TIFF / BigTIFF (DNG, ARW, CR2, NEF, PEF, SRW, RWL, 3FR, etc.)
  const tiffLE = b0 === 0x49 && b1 === 0x49 && (b2 === 0x2a || b2 === 0x2b) && b3 === 0x00;
  const tiffBE = b0 === 0x4d && b1 === 0x4d && b2 === 0x00 && (b3 === 0x2a || b3 === 0x2b);
  // Olympus ORF (IIRO / IIRS / MMOR)
  const orf =
    (b0 === 0x49 && b1 === 0x49 && b2 === 0x52 && (b3 === 0x4f || b3 === 0x53)) ||
    (b0 === 0x4d && b1 === 0x4d && b2 === 0x4f && b3 === 0x52);
  // Panasonic RW2 (IIU\0)
  const rw2 = b0 === 0x49 && b1 === 0x49 && b2 === 0x55 && b3 === 0x00;
  // Canon CR3 (ISO BMFF ftypcrx)
  const cr3 = ascii(header, 4, 8) === 'ftyp' && ascii(header, 8, 11) === 'crx';
  // Fujifilm RAF
  const raf = ascii(header, 0, 15) === 'FUJIFILMCCD-RAW';
  // Canon CRW (CIFF)
  const crw = b0 === 0x49 && b1 === 0x49 && ascii(header, 6, 14) === 'HEAPCCDR';
  // Minolta MRW & Sigma X3F
  const mrw = b0 === 0x00 && ascii(header, 1, 4) === 'MRM';
  const x3f = ascii(header, 0, 4) === 'FOVb';

  return tiffLE || tiffBE || orf || rw2 || cr3 || raf || crw || mrw || x3f;
}

export async function validatePhoto(file: File) {
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const jpeg = header[0] === 255 && header[1] === 216;
  const png = header[0] === 137 && ascii(header, 1, 4) === 'PNG';
  const webp = ascii(header, 0, 4) === 'RIFF' && ascii(header, 8, 12) === 'WEBP';
  const raw = isRawFilename(file.name) && hasRawHeader(header);

  if (!jpeg && !png && !webp && !raw) {
    throw Error('支持 JPG、PNG、WebP 及相机 RAW（ARW/CR2/CR3/NEF/RAF/DNG 等）');
  }
  const maxBytes = raw ? 150 * 1024 * 1024 : 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw Error(raw ? '单张 RAW 不能超过 150MB' : '单张不能超过 50MB');
  }
  const bytes = await file.arrayBuffer();
  const hash = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    : (await import('@noble/hashes/sha2.js')).sha256(new Uint8Array(bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}
