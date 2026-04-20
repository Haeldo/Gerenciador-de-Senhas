import React, { useState } from 'react';
import { DecryptedPassword } from '../types';
import { MoreVertical, Copy, Check, Key, CreditCard, FileText, User, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../store/useStore';

interface Props {
  passwords: DecryptedPassword[];
  onSelect: (id: string) => void;
}

export default function PasswordList({ passwords, onSelect }: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { showFavicons } = useStore();

  const handleCopy = (e: React.MouseEvent, password: string, id: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(password);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    setTimeout(() => {
      navigator.clipboard.readText().then(text => {
        if (text === password) navigator.clipboard.writeText('');
      }).catch(() => {});
    }, 10000);
  };

  if (passwords.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-40 text-zinc-500">
        <p>Nenhuma senha encontrada.</p>
      </div>
    );
  }

  // Grouping logic
  const now = Date.now();
  const twoWeeks = now - 14 * 24 * 60 * 60 * 1000;
  const sixtyDays = now - 60 * 24 * 60 * 60 * 1000;
  const ninetyDays = now - 90 * 24 * 60 * 60 * 1000;
  const oneYear = now - 365 * 24 * 60 * 60 * 1000;

  const groups = [
    { label: 'Últimas duas semanas', items: passwords.filter(p => p.updated_at >= twoWeeks) },
    { label: 'Últimos 60 Dias', items: passwords.filter(p => p.updated_at >= sixtyDays && p.updated_at < twoWeeks) },
    { label: 'Últimos 90 Dias', items: passwords.filter(p => p.updated_at >= ninetyDays && p.updated_at < sixtyDays) },
    { label: 'Dentro do último ano', items: passwords.filter(p => p.updated_at >= oneYear && p.updated_at < ninetyDays) },
    { label: 'Mais antigos', items: passwords.filter(p => p.updated_at < oneYear) },
  ].filter(g => g.items.length > 0);

  const getInitials = (name: string) => {
    return name.substring(0, 2).toUpperCase();
  };

  const getDomain = (url: string) => {
    try {
      const { hostname } = new URL(url.startsWith('http') ? url : `https://${url}`);
      return hostname;
    } catch {
      return null;
    }
  };

  const getIcon = (type?: string) => {
    switch (type) {
      case 'card': return <CreditCard size={14} className="text-zinc-400" />;
      case 'note': return <FileText size={14} className="text-zinc-400" />;
      case 'identity': return <User size={14} className="text-zinc-400" />;
      default: return <Key size={14} className="text-zinc-400" />;
    }
  };

  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <div key={group.label}>
          <h3 className="text-sm font-semibold text-zinc-100 mb-4 ml-2">{group.label}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {group.items.map((p) => {
              const domain = p.url ? getDomain(p.url) : null;
              const faviconUrl = showFavicons && domain ? `https://icons.duckduckgo.com/ip3/${domain}.ico` : null;
              
              return (
                <motion.div
                  layoutId={`card-${p.id}`}
                  key={p.id}
                  onClick={() => onSelect(p.id)}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[#241d35] hover:bg-white/10 border border-white/5 cursor-pointer transition-colors group"
                >
                  <div className="flex items-center gap-4 overflow-hidden">
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg flex-shrink-0 bg-emerald-500/10 border border-emerald-500/20 overflow-hidden relative">
                      {faviconUrl && (
                        <img 
                          src={faviconUrl} 
                          alt={p.service} 
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 object-contain absolute inset-0 m-auto z-10" 
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }} 
                        />
                      )}
                      <span className={faviconUrl ? 'opacity-0' : 'text-emerald-400'}>{getInitials(p.service)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {getIcon(p.type)}
                        <h4 className="font-semibold text-zinc-100 truncate text-base">{p.service}</h4>
                      </div>
                      <p className="text-sm text-zinc-400 truncate">
                        {p.type === 'card' ? p.cardNumber?.replace(/.(?=.{4})/g, '•') : p.type === 'note' ? 'Nota Segura' : p.type === 'identity' ? p.cpf || p.firstName : p.username}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {p.url && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const targetUrl = p.url!.startsWith('http') ? p.url! : `https://${p.url}`;
                          window.open(targetUrl, '_blank', 'noopener,noreferrer');
                        }}
                        className="p-2 text-zinc-500 hover:text-emerald-400 transition-colors"
                        title="Abrir Site"
                      >
                        <ExternalLink size={18} />
                      </button>
                    )}
                    {p.type === 'password' && p.password && (
                      <button
                        onClick={(e) => handleCopy(e, p.password!, p.id)}
                        className="p-2 text-zinc-500 hover:text-zinc-100 transition-colors"
                        title="Copiar senha"
                      >
                        {copiedId === p.id ? <Check size={18} className="text-emerald-500" /> : <Copy size={18} />}
                      </button>
                    )}
                    <button className="p-2 text-zinc-500 hover:text-zinc-100 transition-colors">
                      <MoreVertical size={20} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
