import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';

export interface StoredFile {
  key: string;
  size: number;
}

/**
 * Private file storage (lab reports). Files live outside any public web root and
 * are only served through authorised endpoints or unguessable patient links.
 * Local disk today; implement the same methods over S3/Azure Blob for production.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly root = resolve(process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'));

  async save(folder: string, buffer: Buffer, extension: string): Promise<StoredFile> {
    const safeFolder = folder.replace(/[^a-z0-9-]/gi, '');
    const safeExt = extension.replace(/[^a-z0-9]/gi, '').slice(0, 5).toLowerCase();
    const key = `${safeFolder}/${Date.now()}-${randomBytes(8).toString('hex')}.${safeExt}`;
    const path = this.pathFor(key);
    await mkdir(join(this.root, safeFolder), { recursive: true });
    await writeFile(path, buffer);
    return { key, size: buffer.length };
  }

  open(key: string): Readable {
    const path = this.pathFor(key);
    if (!existsSync(path)) throw new NotFoundException('File not found');
    return createReadStream(path);
  }

  async remove(key: string): Promise<void> {
    await unlink(this.pathFor(key)).catch((err: Error) => this.logger.warn(`Could not delete ${key}: ${err.message}`));
  }

  /** Resolves a key inside the storage root; rejects path traversal. */
  private pathFor(key: string): string {
    const path = resolve(this.root, key);
    if (!path.startsWith(this.root + sep)) throw new NotFoundException('File not found');
    return path;
  }
}
