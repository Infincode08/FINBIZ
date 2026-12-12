import 'dotenv/config'
import { app } from './app'

const port = Number(process.env.PORT ?? 4000)
app.listen(port, () => console.log(`Business Manager API on http://localhost:${port}/api`))
