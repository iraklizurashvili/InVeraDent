import { getDatabase } from '@netlify/database';

const VISIT = `id::int, day::text, start_min AS start, end_min AS "end", service, doctor, name, phone, email, notes, source`;
const BLOCK = `id::int, first_day::text AS "firstDay", last_day::text AS "lastDay", start_min AS start, end_min AS "end", doctor, note`;

const queries = db => ({
  async config() {
    const services = await db.query('SELECT id, doctor, name, minutes, checked FROM services ORDER BY position');
    const settings = await db.query('SELECT chairs, lead_minutes AS "leadMinutes", horizon_days AS "horizonDays" FROM settings');
    return { services: services.rows, settings: settings.rows[0] };
  },
  async agenda(from, to) {
    const visits = await db.query(`SELECT ${VISIT} FROM visits WHERE cancelled_at IS NULL AND day BETWEEN $1 AND $2 ORDER BY day, start_min`, [from, to]);
    const blocks = await db.query(`SELECT ${BLOCK} FROM blocks WHERE first_day <= $2 AND last_day >= $1 ORDER BY first_day, start_min`, [from, to]);
    return { visits: visits.rows, blocks: blocks.rows };
  },
  async blocksFrom(day) {
    return (await db.query(`SELECT ${BLOCK} FROM blocks WHERE last_day >= $1 ORDER BY first_day, start_min`, [day])).rows;
  },
  async countUpcoming(phone, today) {
    const { rows } = await db.query(`SELECT count(*)::int AS n FROM visits WHERE phone = $1 AND day >= $2 AND source = 'site' AND cancelled_at IS NULL`, [phone, today]);
    return rows[0].n;
  },
  async addVisit(v) {
    await db.query(
      'INSERT INTO visits (day, start_min, end_min, service, doctor, name, phone, email, notes, source) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [v.day, v.start, v.end, v.service, v.doctor, v.name, v.phone, v.email, v.notes, v.source],
    );
  },
  async moveVisit(id, v) {
    const { rowCount } = await db.query(
      'UPDATE visits SET day = $2, start_min = $3, end_min = $4, service = $5, doctor = $6 WHERE id = $1 AND cancelled_at IS NULL',
      [id, v.day, v.start, v.end, v.service, v.doctor],
    );
    return rowCount > 0;
  },
  async cancelVisit(id) {
    return (await db.query('UPDATE visits SET cancelled_at = now() WHERE id = $1 AND cancelled_at IS NULL', [id])).rowCount > 0;
  },
  async addBlock(b) {
    await db.query(
      'INSERT INTO blocks (first_day, last_day, start_min, end_min, doctor, note) VALUES ($1, $2, $3, $4, $5, $6)',
      [b.firstDay, b.lastDay, b.start, b.end, b.doctor, b.note],
    );
  },
  async removeBlock(id) {
    return (await db.query('DELETE FROM blocks WHERE id = $1', [id])).rowCount > 0;
  },
  async saveSettings(chairs, lengths) {
    await db.query('UPDATE settings SET chairs = $1', [chairs]);
    for (const [id, minutes] of lengths) await db.query('UPDATE services SET minutes = $2, checked = true WHERE id = $1', [id, minutes]);
  },
});

let store;
export function getStore() {
  if (store) return store;
  const { pool } = getDatabase();
  store = {
    ...queries(pool),
    close: () => pool.end(),
    /** Runs `work` alone: two people booking the same minute are handled one after the other. */
    async exclusive(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(1)');
        const result = await work(queries(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  };
  return store;
}
