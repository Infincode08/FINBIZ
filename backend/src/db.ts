import knexLib from 'knex'
import config from '../knexfile'

export const db = knexLib(config)
// Postgres returns bigint as string; our paise values fit safely in JS numbers.
import pg from 'pg'
pg.types.setTypeParser(20, v => Number(v))
pg.types.setTypeParser(1700, v => Number(v))
pg.types.setTypeParser(1082, v => v) // date columns stay 'YYYY-MM-DD' (no timezone shift)
