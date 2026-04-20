import React, { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { decryptData, generateId } from '../lib/crypto';
import { getDB } from '../lib/db';
import { EncryptedPassword, DecryptedPassword, Vault } from '../types';
import { Search, Plus, Diamond, List, ShieldAlert, User, LogOut, ChevronDown, Home, Star, Settings as SettingsIcon, Trash2, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import PasswordList from './PasswordList';
import PasswordDetail from './PasswordDetail';
import PasswordGenerator from './PasswordGenerator';
import Settings from './Settings';
import VaultSwitcher from './VaultSwitcher';
import CreateMenu from './CreateMenu';

export default function Dashboard() {
  const { cryptoKey, userId, logout, setPasswords, passwords, vaults, setVaults, currentVault, setCurrentVault, email, deletePassword } = useStore();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addingType, setAddingType] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showVaultSwitcher, setShowVaultSwitcher] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [viewMode, setViewMode] = useState<'all' | 'trash'>('all');
  const [loading, setLoading] = useState(true);
  const [showEmptyTrashConfirm, setShowEmptyTrashConfirm] = useState(false);

  useEffect(() => {
    const fetchVaults = async () => {
      if (!userId) return;
      try {
        const db = await getDB();
        let data = await db.getAllFromIndex('vaults', 'by-user', userId);
        
        if (data.length === 0) {
          const defaultId = generateId();
          const defaultVault = {
            id: defaultId,
            user_id: userId,
            name: 'Meu Cofre Principal',
            created_at: Date.now()
          };
          await db.put('vaults', defaultVault);
          data = [defaultVault];
        }
        
        data.sort((a, b) => a.created_at - b.created_at);
        setVaults(data);
        if (!currentVault && data.length > 0) {
          setCurrentVault(data[0]);
        }
      } catch (err) {
        console.error('Failed to fetch vaults', err);
      }
    };
    fetchVaults();
  }, [userId, setVaults, currentVault, setCurrentVault]);

  useEffect(() => {
    const fetchPasswords = async () => {
      if (!cryptoKey || !userId || !currentVault) return;
      setLoading(true);
      try {
        const db = await getDB();
        let encrypted = await db.getAllFromIndex('passwords', 'by-user', userId);
        
        // Filter by vaultId
        encrypted = encrypted.filter(p => p.vault_id === currentVault.id || p.vault_id === null);
        encrypted.sort((a, b) => b.updated_at - a.updated_at);
        
        const decrypted: DecryptedPassword[] = [];
        for (const enc of encrypted) {
          try {
            const jsonStr = await decryptData(cryptoKey, enc.ciphertext, enc.iv);
            const data = JSON.parse(jsonStr);
            decrypted.push({
              ...data,
              id: enc.id,
              vault_id: enc.vault_id,
              category: enc.category,
              is_favorite: Boolean(enc.is_favorite),
              created_at: enc.created_at,
              updated_at: enc.updated_at,
              deleted_at: enc.deleted_at || null,
            });
          } catch (e) {
            console.error('Failed to decrypt password', enc.id, e);
          }
        }
        setPasswords(decrypted);
      } catch (err) {
        console.error('Failed to fetch passwords', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPasswords();
  }, [cryptoKey, userId, currentVault, setPasswords]);

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    const resetTimer = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => logout(), 5 * 60 * 1000);
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('click', resetTimer);
    window.addEventListener('scroll', resetTimer);

    resetTimer();
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('click', resetTimer);
      window.removeEventListener('scroll', resetTimer);
    };
  }, [logout]);

  const filteredPasswords = passwords.filter((p) => {
    const matchesSearch = p.service.toLowerCase().includes(search.toLowerCase()) || 
                          p.username.toLowerCase().includes(search.toLowerCase());
    const isDeleted = Boolean(p.deleted_at);
    
    if (viewMode === 'trash') {
      return matchesSearch && isDeleted;
    } else {
      return matchesSearch && !isDeleted;
    }
  });

  const handleEmptyTrash = async () => {
    try {
      const db = await getDB();
      for (const p of filteredPasswords) {
        await db.delete('passwords', p.id);
        deletePassword(p.id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setShowEmptyTrashConfirm(false);
    }
  };

  return (
    <div className="flex justify-center h-[100dvh] bg-black font-sans text-zinc-100">
      {/* Main Container - Responsive */}
      <div className="w-full max-w-5xl bg-[#1a1525] h-[100dvh] relative flex flex-col shadow-2xl overflow-hidden md:border-x md:border-white/10">
        
        {/* Top Bar */}
        <header className="px-4 py-3 flex items-center justify-between gap-3 sticky top-0 bg-transparent backdrop-blur-md z-20 border-b border-white/5">
          <button 
            onClick={() => setShowVaultSwitcher(true)}
            className="flex items-center gap-2 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 px-3 py-2 rounded-xl transition-colors flex-shrink-0"
          >
            <Home size={20} />
            <span className="font-medium hidden sm:inline">{currentVault?.name || 'Cofre'}</span>
            <ChevronDown size={16} />
          </button>
          
          <div className="flex-1 relative max-w-xl mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
            <input 
              type="text" 
              placeholder="Pesquisar..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-full pl-10 pr-4 py-2.5 text-sm text-emerald-100 placeholder-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
            />
          </div>

          <div className="flex items-center gap-3 bg-white/5 rounded-xl p-2 pr-3">
            <div className="w-8 h-8 rounded-lg bg-[#7e7eff] flex items-center justify-center text-white font-bold">
              {email?.[0].toUpperCase()}
            </div>
            <div className="flex-col hidden sm:flex">
              <span className="text-sm font-medium text-white">{email}</span>
              <span className="text-xs text-zinc-400 flex items-center gap-1"><Star size={10} /> Proton Free</span>
            </div>
            <button onClick={() => setShowSettings(true)} className="text-zinc-400 hover:text-white ml-2 transition-colors">
              <SettingsIcon size={18} />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto pb-24 px-4 md:px-8">
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : viewMode === 'trash' ? (
            <div className="pt-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-zinc-100 flex items-center gap-2">
                  <Trash2 size={24} className="text-red-400" /> Lixeira
                </h2>
                <div className="flex items-center gap-2">
                  {filteredPasswords.length > 0 && (
                    <button 
                      onClick={() => setShowEmptyTrashConfirm(true)}
                      className="text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Esvaziar Lixeira
                    </button>
                  )}
                  <button onClick={() => setViewMode('all')} className="text-zinc-400 hover:text-white px-2">
                    <ArrowLeft size={20} />
                  </button>
                </div>
              </div>
              <PasswordList 
                passwords={filteredPasswords} 
                onSelect={(id) => { setSelectedId(id); setAddingType(null); }} 
              />
            </div>
          ) : (
            <PasswordList 
              passwords={filteredPasswords} 
              onSelect={(id) => { setSelectedId(id); setAddingType(null); }} 
            />
          )}
        </main>

        {/* Bottom Navigation */}
        <nav className="absolute bottom-0 left-0 right-0 h-16 bg-transparent backdrop-blur-md border-t border-white/5 flex items-center justify-around px-2 z-20 md:hidden">
          <button 
            onClick={() => setViewMode(viewMode === 'all' ? 'trash' : 'all')}
            className={`p-3 transition-colors ${viewMode === 'trash' ? 'text-red-400' : 'text-zinc-400 hover:text-white'}`}
          >
            {viewMode === 'trash' ? <ArrowLeft size={24} /> : <Trash2 size={24} />}
          </button>
          <button 
            onClick={() => setShowCreateMenu(true)}
            className="w-12 h-12 rounded-full bg-transparent border border-white/20 flex items-center justify-center text-white hover:bg-white/10 transition-colors"
          >
            <Plus size={24} />
          </button>
          <button 
            onClick={() => setIsGenerating(true)}
            className="p-3 text-zinc-400 hover:text-white transition-colors"
          >
            <ShieldAlert size={24} />
          </button>
          <button 
            onClick={() => setShowSettings(true)}
            className="p-3 text-zinc-400 hover:text-white transition-colors"
          >
            <User size={24} />
          </button>
        </nav>

        {/* Desktop Floating Action Buttons */}
        <div className="hidden md:flex flex-col gap-3 absolute bottom-6 right-6 z-20">
          <button 
            onClick={() => setViewMode(viewMode === 'all' ? 'trash' : 'all')}
            className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors shadow-lg ${viewMode === 'trash' ? 'bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20' : 'bg-[#241d35] border-white/10 text-zinc-300 hover:text-white hover:bg-white/10'}`}
            title={viewMode === 'trash' ? "Voltar" : "Lixeira"}
          >
            {viewMode === 'trash' ? <ArrowLeft size={20} /> : <Trash2 size={20} />}
          </button>
          <button 
            onClick={() => setIsGenerating(true)}
            className="w-12 h-12 rounded-full bg-[#241d35] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors shadow-lg"
            title="Gerador de Senhas"
          >
            <ShieldAlert size={20} />
          </button>
          <button 
            onClick={() => setShowSettings(true)}
            className="w-12 h-12 rounded-full bg-[#241d35] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors shadow-lg"
            title="Configurações"
          >
            <User size={20} />
          </button>
          <button 
            onClick={() => setShowCreateMenu(true)}
            className="w-14 h-14 rounded-full bg-indigo-500 flex items-center justify-center text-white hover:bg-indigo-600 transition-colors shadow-lg"
            title="Adicionar Item"
          >
            <Plus size={28} />
          </button>
        </div>

        {/* Create Menu */}
        <CreateMenu 
          isOpen={showCreateMenu} 
          onClose={() => setShowCreateMenu(false)} 
          onSelect={(type) => {
            if (type === 'alias' || type === 'other') {
              alert(`Criação de ${type} ainda não implementada.`);
              return;
            }
            setSelectedId(null);
            setAddingType(type === 'login' ? 'password' : type);
          }} 
        />

        {/* Detail Panel */}
        <AnimatePresence>
          {(selectedId || addingType) && (
            <PasswordDetail 
              id={selectedId} 
              type={addingType}
              onClose={() => { setSelectedId(null); setAddingType(null); }} 
            />
          )}
        </AnimatePresence>

        {/* Generator Modal */}
        <AnimatePresence>
          {isGenerating && (
            <PasswordGenerator onClose={() => setIsGenerating(false)} />
          )}
        </AnimatePresence>

        {/* Settings Modal */}
        <AnimatePresence>
          {showSettings && (
            <Settings onClose={() => setShowSettings(false)} />
          )}
        </AnimatePresence>

        {/* Vault Switcher Modal */}
        <AnimatePresence>
          {showVaultSwitcher && (
            <VaultSwitcher onClose={() => setShowVaultSwitcher(false)} />
          )}
        </AnimatePresence>

        {showEmptyTrashConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-[#241d35] border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
              <h3 className="text-xl font-bold text-white mb-2">Esvaziar Lixeira</h3>
              <p className="text-zinc-400 mb-6">
                Esta ação não pode ser desfeita. Todos os {filteredPasswords.length} itens na lixeira serão apagados para sempre.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowEmptyTrashConfirm(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors font-medium"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleEmptyTrash}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white transition-colors font-medium"
                >
                  Esvaziar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
