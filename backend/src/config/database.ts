
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error(
        'DATABASE_URL is missing. Please configure it in your environment.'
    );
}

export const pool = new Pool({
    connectionString,
    ssl: {
        rejectUnauthorized: false,
    },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});

pool.on('connect', () => {
    console.log('[PostgreSQL] New database connection established.');
});

pool.on('error', (err) => {
    console.error('[PostgreSQL] Unexpected pool error:', err.message);
});

export async function testDatabaseConnection(): Promise<void> {
    const result = await pool.query('SELECT NOW() AS current_time');

    console.log(
        '[PostgreSQL] Database connection successful:',
        result.rows[0].current_time
    );
}
