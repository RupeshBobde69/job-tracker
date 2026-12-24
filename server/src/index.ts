import { app } from './app.js';
import { initDb } from './db.js';

await initDb();
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));

// Vercel runs this export; everywhere else, listen() above starts the server.
export default app;
