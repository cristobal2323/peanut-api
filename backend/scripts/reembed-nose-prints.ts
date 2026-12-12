import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { BiometricsService } from '../src/biometrics/biometrics.service';

// Encola la regeneración de las huellas de trufa hechas con una versión anterior del modelo.
// Ejecutar después de desplegar un modelo nuevo en TrufaNet. Los trabajos los procesa este
// proceso mientras cierra y, los que queden, el backend en marcha.

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const result = await app.get(BiometricsService).enqueueStaleNosePrints();
  console.log(`Modelo actual: ${result.modelVersion}. Huellas encoladas: ${result.enqueued}.`);
  await app.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
