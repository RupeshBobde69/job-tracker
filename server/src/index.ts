import { app, vercelApp } from './app.js';
import { initDb } from './db.js';

await initDb();

// Vercel calls the exported app itself. Everywhere else, start a server.
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
}

export default vercelApp;
