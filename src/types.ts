export interface EncryptedPassword {
  id: string;
  vault_id?: string;
  ciphertext: string;
  iv: string;
  category: string;
  is_favorite: number;
  created_at: number;
  updated_at: number;
  deleted_at?: number | null;
}

export interface DecryptedPassword {
  id: string;
  vault_id?: string;
  type?: 'password' | 'card' | 'note' | 'identity';
  service: string;
  username: string;
  password?: string;
  url?: string;
  notes?: string;
  category: string;
  is_favorite: boolean;
  created_at: number;
  updated_at: number;
  deleted_at?: number | null;
  
  // Card fields
  cardName?: string;
  cardNumber?: string;
  cardExpMonth?: string;
  cardExpYear?: string;
  cardCvv?: string;
  cardPin?: string;

  // Identity fields
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  cpf?: string;
  rg?: string;
  address?: string;
  phone?: string;
}

export interface Vault {
  id: string;
  name: string;
  created_at: number;
}
