import { config } from './config'
import { app } from './app'
import { checkDbRole, db } from './db'
import { startScheduler } from './jobs'

await checkDbRole()
const server = app.listen(config.port, () => console.log(`INFINCODE API on :${config.port}`))
startScheduler()
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => db.destroy().then(() => process.exit(0))))
