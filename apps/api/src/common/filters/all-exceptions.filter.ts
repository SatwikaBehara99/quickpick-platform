import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/** Sanitizes unhandled exceptions so stack traces and DB details are never leaked in responses. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = req.requestId ?? 'unknown';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (status >= 500) {
        this.logger.error(
          JSON.stringify({
            requestId,
            method: req.method,
            path: req.originalUrl?.split('?')[0],
            statusCode: status,
            message: exception.message,
          }),
        );
      }

      if (typeof body === 'string') {
        res.status(status).json({
          statusCode: status,
          message: body,
          requestId,
        });
        return;
      }

      res.status(status).json({
        ...(body as Record<string, unknown>),
        requestId,
      });
      return;
    }

    const errName = exception instanceof Error ? exception.name : 'UnknownError';
    const errMessage = exception instanceof Error ? exception.message : 'Unexpected failure';
    this.logger.error(
      JSON.stringify({
        requestId,
        method: req.method,
        path: req.originalUrl?.split('?')[0],
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        error: errName,
        detail: errMessage,
      }),
    );

    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      requestId,
    });
  }
}
