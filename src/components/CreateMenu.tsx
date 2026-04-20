import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, CreditCard, FileText, IdCard, Wrench, Key, X, Layers } from 'lucide-react';
import { useStore } from '../store/useStore';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (type: string) => void;
}

export default function CreateMenu({ isOpen, onClose, onSelect }: Props) {
  const passwords = useStore(state => state.passwords);
  
  const counts = {
    todos: passwords.length,
    login: passwords.filter(p => !p.type || p.type === 'password').length,
    card: passwords.filter(p => p.type === 'card').length,
    note: passwords.filter(p => p.type === 'note').length,
    identity: passwords.filter(p => p.type === 'identity').length,
    other: 0,
    password: passwords.filter(p => !p.type || p.type === 'password').length,
  };

  const items = [
    { id: 'todos', label: 'Todos', icon: Layers, color: 'text-blue-400', bg: 'bg-blue-500/10', count: counts.todos, badgeColor: 'bg-blue-500/20 text-blue-300' },
    { id: 'login', label: 'Início de sessão', icon: User, color: 'text-indigo-400', bg: 'bg-indigo-500/10', count: counts.login, badgeColor: 'bg-indigo-500/20 text-indigo-300' },
    { id: 'card', label: 'Cartão', icon: CreditCard, color: 'text-green-400', bg: 'bg-green-500/10', count: counts.card, badgeColor: 'bg-green-500/20 text-green-300' },
    { id: 'note', label: 'Nota', icon: FileText, color: 'text-orange-400', bg: 'bg-orange-500/10', count: counts.note, badgeColor: 'bg-orange-500/20 text-orange-300' },
    { id: 'identity', label: 'Identidade', icon: IdCard, color: 'text-purple-400', bg: 'bg-purple-500/10', count: counts.identity, badgeColor: 'bg-purple-500/20 text-purple-300' },
    { id: 'other', label: 'Outros', icon: Wrench, color: 'text-zinc-400', bg: 'bg-zinc-500/10', count: counts.other, locked: true, badgeColor: 'bg-zinc-500/20 text-zinc-300' },
    { id: 'password', label: 'Senha', icon: Key, color: 'text-rose-400', bg: 'bg-rose-500/10', count: counts.password, badgeColor: 'bg-rose-500/20 text-rose-300' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-20 right-4 md:bottom-24 md:right-6 z-50 w-64 bg-[#241d35] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="p-2 flex flex-col gap-1">
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.id === 'todos') {
                      onClose();
                      return;
                    }
                    if (!item.locked) {
                      onSelect(item.id);
                      onClose();
                    }
                  }}
                  className={`flex items-center gap-3 p-3 rounded-xl transition-colors text-left ${
                    item.locked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/5'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${item.bg} ${item.color}`}>
                    <item.icon size={20} />
                  </div>
                  <span className="flex-1 font-medium text-zinc-200">{item.label}</span>
                  <span className={`${item.badgeColor} text-xs font-bold px-2 py-1 rounded-full`}>
                    {String(item.count).padStart(2, '0')}
                  </span>
                  {item.locked && <Key size={14} className="text-zinc-500 ml-1" />}
                </button>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
