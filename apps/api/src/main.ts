import 'dotenv/config';
import { createApp } from './bootstrap';
import { CONFIG, type AppConfig } from './config';
async function main() {
  const app = await createApp();
  await app.listen(app.get<AppConfig>(CONFIG).PORT, '0.0.0.0');
}
void main().catch(() => {
  process.stderr.write(
    'Application startup failed. Check private configuration and database availability.\n',
  );
  process.exitCode = 1;
});
