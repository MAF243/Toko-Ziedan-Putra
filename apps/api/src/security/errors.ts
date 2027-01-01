import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AppRequest } from './context';
@Catch()
export class SafeErrors implements ExceptionFilter {
  private readonly logger = new Logger('Security');
  catch(error: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest<AppRequest>();
    const res = host.switchToHttp().getResponse<Response>();
    const parserStatus =
      typeof error === 'object' && error !== null && 'status' in error
        ? error.status
        : undefined;
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : parserStatus === 413
          ? 413
          : parserStatus === 400
            ? 400
            : 500;
    const codes: Record<number, string> = {
      400: 'INVALID_REQUEST',
      401: 'UNAUTHENTICATED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      413: 'PAYLOAD_TOO_LARGE',
      429: 'RATE_LIMITED',
    };
    const code = codes[status] ?? 'INTERNAL_ERROR';
    this.logger.warn({
      event: 'request_denied',
      status,
      code,
      requestId: req.requestId,
    });
    if (status === 429) res.setHeader('Retry-After', '900');
    res.status(status).json({
      error: {
        code,
        message: 'Permintaan tidak dapat diproses.',
        requestId: req.requestId,
      },
    });
  }
}
