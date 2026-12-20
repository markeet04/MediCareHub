import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import type { ApiError } from '@hp/shared';

/** Maps known database errors to clean HTTP responses instead of 500s. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.map(exception);
    if (body.statusCode >= 500) this.logger.error(exception.message, exception.stack);
    res.status(body.statusCode).json(body);
  }

  private map(e: Prisma.PrismaClientKnownRequestError): ApiError {
    switch (e.code) {
      case 'P2002': {
        const target = (e.meta?.target as string[] | string | undefined) ?? [];
        const fields = Array.isArray(target) ? target.join(', ') : target;
        return { statusCode: HttpStatus.CONFLICT, error: 'Conflict', message: `A record with this ${fields || 'value'} already exists` };
      }
      case 'P2025':
        return { statusCode: HttpStatus.NOT_FOUND, error: 'Not Found', message: 'Record not found' };
      case 'P2003':
        return { statusCode: HttpStatus.CONFLICT, error: 'Conflict', message: 'This record is referenced by other data and cannot be changed' };
      default:
        return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, error: 'Internal Server Error', message: 'Database error' };
    }
  }
}
