import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

// One shared connection: a write outside a transaction would join the open
// one and vanish on rollback. Drop this once the adapter locks (Prisma 7.11).
export class SerializedSqlite extends PrismaBetterSqlite3 {
  async connect() {
    const connection = await super.connect();
    const startTransaction = connection.startTransaction.bind(connection);
    const queryRaw = connection.queryRaw.bind(connection);
    const executeRaw = connection.executeRaw.bind(connection);

    let last = Promise.resolve();
    const acquire = async () => {
      const previous = last;
      let release!: () => void;
      last = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      return release;
    };
    const write = async <T>(run: () => Promise<T>) => {
      const release = await acquire();
      try {
        return await run();
      } finally {
        release();
      }
    };

    connection.queryRaw = (query) =>
      /^\s*(SELECT|PRAGMA)\b/i.test(query.sql)
        ? queryRaw(query)
        : write(() => queryRaw(query));
    connection.executeRaw = (query) => write(() => executeRaw(query));
    connection.startTransaction = async (isolationLevel) => {
      const release = await acquire();
      try {
        const transaction = await startTransaction(isolationLevel);
        const commit = transaction.commit.bind(transaction);
        const rollback = transaction.rollback.bind(transaction);
        transaction.commit = () => commit().finally(release);
        transaction.rollback = async () => {
          // A failed COMMIT leaves the transaction open.
          await transaction
            .executeRaw({ sql: "ROLLBACK", args: [], argTypes: [] })
            .catch(() => undefined);
          await rollback().finally(release);
        };
        return transaction;
      } catch (error) {
        release();
        throw error;
      }
    };
    return connection;
  }
}
