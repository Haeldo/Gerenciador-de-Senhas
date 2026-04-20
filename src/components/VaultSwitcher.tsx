import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { Vault } from '../types';
import { getDB } from '../lib/db';
import { generateId, deriveKey, hashKeyForAuth, hashWithSalt } from '../lib/crypto';
import { X, Plus, Shield, Check, Fingerprint } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  onClose: () => void;
}

export default function VaultSwitcher({ onClose }: Props) {
  const { vaults, currentVault, setCurrentVault, userId } = useStore();
  const [isCreating, setIsCreating] = useState(false);
  const [newVaultName, setNewVaultName] = useState('');
  const [loading, setLoading] = useState(false);
  const [unlockingVault, setUnlockingVault] = useState<Vault | null>(null);
  const [masterPassword, setMasterPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');

  const handleCreateVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVaultName.trim() || !userId) return;
    setLoading(true);
    try {
      const db = await getDB();
      const newVault = {
        id: generateId(),
        user_id: userId,
        name: newVaultName,
        created_at: Date.now()
      };
      await db.put('vaults', newVault);
      useStore.getState().setVaults([...vaults, newVault]);
      setIsCreating(false);
      setNewVaultName('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectVault = (vault: Vault) => {
    if (currentVault?.id === vault.id) {
      onClose();
      return;
    }
    setUnlockingVault(vault);
    setMasterPassword('');
    setUnlockError('');
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockingVault || !userId) return;
    setLoading(true);
    setUnlockError('');
    try {
      const email = useStore.getState().email;
      if (!email) throw new Error('Email not found');

      const db = await getDB();
      const user = await db.getFromIndex('users', 'by-email', email);
      if (!user) throw new Error('Usuário não encontrado');

      const key = await deriveKey(masterPassword, user.master_salt);
      const authHash = await hashKeyForAuth(key);
      const derivedHash = await hashWithSalt(authHash, user.server_salt);

      if (derivedHash !== user.master_hash) {
        throw new Error('Senha incorreta');
      }

      setCurrentVault(unlockingVault);
      onClose();
    } catch (err: any) {
      setUnlockError(err.message || 'Erro ao desbloquear');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricUnlock = async () => {
    try {
      // Simulate WebAuthn / Biometric prompt
      // In a real app, this would use navigator.credentials.get(...)
      if (window.PublicKeyCredential) {
        // Just a dummy delay to simulate the OS prompt
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (unlockingVault) {
          setCurrentVault(unlockingVault);
          onClose();
        }
      } else {
        setUnlockError('Biometria não suportada neste dispositivo');
      }
    } catch (err) {
      setUnlockError('Falha na biometria');
    }
  };

  if (unlockingVault) {
    return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-sm bg-[#1a1525] border border-white/10 rounded-2xl shadow-2xl overflow-hidden p-6"
        >
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-zinc-100">Desbloquear Cofre</h3>
            <button onClick={() => setUnlockingVault(null)} className="text-zinc-400 hover:text-white">
              <X size={20} />
            </button>
          </div>
          
          <p className="text-zinc-400 text-sm mb-6">
            Digite sua senha mestra para acessar o cofre <strong className="text-white">{unlockingVault.name}</strong>.
          </p>

          <form onSubmit={handleUnlock} className="space-y-4">
            <input
              type="password"
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              placeholder="Senha Mestra"
              autoFocus
            />
            {unlockError && <p className="text-red-400 text-sm">{unlockError}</p>}
            
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#b4b4ff] hover:bg-[#a0a0ff] text-[#14101e] font-bold rounded-xl px-4 py-3 transition-colors"
            >
              {loading ? 'Verificando...' : 'Desbloquear'}
            </button>
          </form>

          <div className="mt-4">
            <button
              onClick={handleBiometricUnlock}
              className="w-full bg-transparent border border-white/10 hover:bg-white/5 text-zinc-300 font-medium rounded-xl px-4 py-3 transition-colors flex items-center justify-center gap-2"
            >
              <Fingerprint size={20} />
              Usar Biometria
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-sm bg-[#1a1525] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
      >
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-100">Meus Cofres</h2>
          <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-2 overflow-y-auto flex-1">
          {vaults.map(vault => (
            <button
              key={vault.id}
              onClick={() => handleSelectVault(vault)}
              className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors ${currentVault?.id === vault.id ? 'bg-[#b4b4ff]/10 text-[#b4b4ff]' : 'text-zinc-300 hover:bg-white/5'}`}
            >
              <div className="flex items-center gap-3">
                <Shield size={18} className={currentVault?.id === vault.id ? 'text-[#b4b4ff]' : 'text-zinc-500'} />
                <span className="font-medium">{vault.name}</span>
              </div>
              {currentVault?.id === vault.id && <Check size={18} />}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-white/5 bg-[#1a1525]">
          {isCreating ? (
            <form onSubmit={handleCreateVault} className="flex gap-2">
              <input
                type="text"
                value={newVaultName}
                onChange={(e) => setNewVaultName(e.target.value)}
                placeholder="Nome do cofre"
                className="flex-1 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 text-sm text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                autoFocus
              />
              <button
                type="submit"
                disabled={loading || !newVaultName.trim()}
                className="bg-[#b4b4ff] text-[#14101e] px-3 py-2 rounded-xl text-sm font-bold disabled:opacity-50"
              >
                Criar
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-3 py-2 text-zinc-400 hover:text-white text-sm"
              >
                Cancelar
              </button>
            </form>
          ) : (
            <button
              onClick={() => setIsCreating(true)}
              className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium text-zinc-300 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
            >
              <Plus size={18} />
              Criar novo cofre
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
