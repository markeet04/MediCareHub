import { BadRequestException, Injectable } from '@nestjs/common';
import { PasswordAlgo } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

const ARGON_OPTIONS: argon2.HashOptions & { raw?: false } = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

@Injectable()
export class PasswordService {
  /** Real hash of a random value; verifying against it keeps login timing constant for unknown usernames. */
  private readonly dummyHash = argon2.hash(randomUUID(), ARGON_OPTIONS);

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, ARGON_OPTIONS);
  }

  async verify(plain: string, hash: string, algo: PasswordAlgo): Promise<boolean> {
    if (algo === PasswordAlgo.SHA256_LEGACY) {
      // Legacy Blazor HMS: base64(SHA-256(password)), unsalted.
      const candidate = Buffer.from(createHash('sha256').update(plain, 'utf8').digest('base64'));
      const stored = Buffer.from(hash);
      return candidate.length === stored.length && timingSafeEqual(candidate, stored);
    }
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }

  async burnTime(plain: string): Promise<void> {
    await argon2.verify(await this.dummyHash, plain).catch(() => false);
  }

  /** Readable temporary password, e.g. "Kite-4827-Moon". */
  generateTemporary(): string {
    const words = ['Kite', 'Moon', 'Rose', 'Lake', 'Star', 'Palm', 'Wave', 'Leaf', 'Rain', 'Sand', 'Hill', 'Bird'];
    const pick = () => words[randomInt(words.length)]!;
    return `${pick()}-${randomInt(1000, 10000)}-${pick()}`;
  }

  assertStrong(password: string, username: string): void {
    const problems: string[] = [];
    if (password.length < 10) problems.push('at least 10 characters');
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) problems.push('letters and numbers');
    if (password.toLowerCase().includes(username.toLowerCase())) problems.push('must not contain your username');
    if (problems.length) throw new BadRequestException(`Password must have: ${problems.join(', ')}`);
  }
}
