import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, ConsoleLogger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import type { Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { CONFIG, type AppConfig } from './config';
import { SafeErrors } from './security/errors';
import type { AppRequest } from './security/context';
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: new ConsoleLogger({ json: true }),
  });
  const config = app.get<AppConfig>(CONFIG);
  const requestLogger = new ConsoleLogger('HTTP', { json: true });
  app.disable('x-powered-by');
  app.set('trust proxy', Number(config.TRUST_PROXY_HOPS));
  app.use((req: AppRequest, res: Response, next: NextFunction) => {
    req.requestId = randomUUID();
    const started = Date.now();
    res.on('finish', () =>
      requestLogger.log({
        event: 'request_complete',
        requestId: req.requestId,
        status: res.statusCode,
        durationMs: Date.now() - started,
      }),
    );
    res.setHeader('X-Request-Id', req.requestId);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    next();
  });
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: config.NODE_ENV === 'production' ? [] : null,
        },
      },
      hsts:
        config.NODE_ENV === 'production'
          ? { maxAge: 31536000, includeSubDomains: true }
          : false,
    }),
  );
  app.enableCors({
    origin: (origin, callback) => callback(null, origin === config.APP_ORIGIN),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key'],
  });
  const productJson = json({ limit: '384kb', strict: true });
  const defaultJson = json({ limit: '16kb', strict: true });
  app.use((req: AppRequest, res: Response, next: NextFunction) => {
    if (
      (req.method === 'POST' || req.method === 'PATCH') &&
      /^\/api\/v1\/organizations\/[0-9a-fA-F-]{36}\/products(\/[0-9a-fA-F-]{36})?(\?.*)?$/.test(
        req.originalUrl || req.url,
      )
    ) {
      return productJson(req, res, next);
    }
    return defaultJson(req, res, next);
  });
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      validationError: { target: false, value: false },
    }),
  );
  app.useGlobalFilters(new SafeErrors());
  if (config.NODE_ENV !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('OptiBiz foundation')
        .setVersion('1')
        .addCookieAuth(config.cookieName)
        .build(),
    );
    // Serve the JSON contract only; the Swagger UI's inline script conflicts with CSP.
    SwaggerModule.setup('api/docs', app, document, {
      ui: false,
      raw: ['json'],
      jsonDocumentUrl: '/api/openapi.json',
    });
  }
  app.enableShutdownHooks();
  return app;
}
