import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Shared by main.ts and the e2e tests, so tests run the app exactly as it is served. */
export function configureApp(app: INestApplication, { docs = true } = {}) {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip properties that aren't in the DTO
      forbidNonWhitelisted: true, // ...and reject requests that send them
      transform: true,
    }),
  );
  app.enableCors({
    // Ionic dev server, Capacitor apps on iOS/Android, and the web build.
    origin: (
      process.env.CORS_ORIGINS ??
      'http://localhost:8100,capacitor://localhost,http://localhost,ionic://localhost'
    ).split(','),
  });
  if (docs) {
    const config = new DocumentBuilder()
      .setTitle('FitSlot API')
      .setDescription(
        'Gym class booking with waitlists. Sign in with POST /api/auth/login, then click Authorize and paste the token.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, () =>
      SwaggerModule.createDocument(app, config),
    );
  }
  return app;
}
