import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface VaultDB extends DBSchema {
  users: {
    key: string;
    value: {
      id: string;
      email: string;
      master_hash: string;
      server_salt: string;
      master_salt: string;
    };
    indexes: { 'by-email': string };
  };
  vaults: {
    key: string;
    value: {
      id: string;
      user_id: string;
      name: string;
      created_at: number;
    };
    indexes: { 'by-user': string };
  };
  passwords: {
    key: string;
    value: {
      id: string;
      user_id: string;
      vault_id: string | null;
      ciphertext: string;
      iv: string;
      category: string;
      is_favorite: number;
      created_at: number;
      updated_at: number;
      deleted_at?: number | null;
    };
    indexes: { 'by-user': string; 'by-vault': string };
  };
}

let dbPromise: Promise<IDBPDatabase<VaultDB>> | null = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<VaultDB>('vault_v2_local', 1, {
      upgrade(db) {
        const userStore = db.createObjectStore('users', { keyPath: 'id' });
        userStore.createIndex('by-email', 'email', { unique: true });

        const vaultStore = db.createObjectStore('vaults', { keyPath: 'id' });
        vaultStore.createIndex('by-user', 'user_id');

        const passwordStore = db.createObjectStore('passwords', { keyPath: 'id' });
        passwordStore.createIndex('by-user', 'user_id');
        passwordStore.createIndex('by-vault', 'vault_id');
      },
    });
  }
  return dbPromise;
}
