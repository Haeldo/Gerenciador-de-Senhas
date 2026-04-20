import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { deriveKey, generateSalt, hashKeyForAuth, hashWithSalt, generateId } from '../lib/crypto';
import { getDB } from '../lib/db';
import { ShieldCheck, Loader2, ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  onBack: () => void;
}

export default function Setup({ onBack }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { setAuth } = useStore();

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('A senha mestra deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas não coincidem.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const salt = generateSalt();
      const key = await deriveKey(password, salt);
      const authHash = await hashKeyForAuth(key);

      const db = await getDB();
      const existingUser = await db.getFromIndex('users', 'by-email', email);
      if (existingUser) {
        throw new Error('Email já cadastrado');
      }

      const id = generateId();
      const serverSalt = generateSalt();
      const serverHash = await hashWithSalt(authHash, serverSalt);

      await db.put('users', {
        id,
        email,
        master_hash: serverHash,
        server_salt: serverSalt,
        master_salt: salt
      });

      localStorage.setItem('vault_email', email);
      setAuth(true, key, id, email);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 font-sans text-zinc-100">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-2xl relative"
      >
        <button 
          onClick={onBack}
          className="absolute top-6 left-6 text-zinc-400 hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft size={24} />
        </button>

        <div className="flex flex-col items-center mb-8 mt-4">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center mb-4">
            <ShieldCheck size={32} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Criar Conta</h1>
          <p className="text-zinc-400 text-sm mt-2 text-center">
            Crie sua conta com e-mail e senha mestra.
          </p>
        </div>

        <form onSubmit={handleSetup} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-1">E-mail</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
              placeholder="seu@email.com"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-1">Senha Mestra</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
              placeholder="••••••••"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-1">Confirmar Senha</label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
              placeholder="••••••••"
              required
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-xl px-4 py-3 transition-colors flex items-center justify-center mt-6"
          >
            {loading ? <Loader2 className="animate-spin" size={20} /> : 'Criar Cofre'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
