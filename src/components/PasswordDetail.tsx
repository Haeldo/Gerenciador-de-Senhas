import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { encryptData, generateId } from '../lib/crypto';
import { getDB } from '../lib/db';
import { DecryptedPassword } from '../types';
import { X, Save, Trash2, Eye, EyeOff, Copy, Check, Wand2, Edit2, Zap, RefreshCcw, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';
import zxcvbn from 'zxcvbn';

interface Props {
  id: string | null;
  type?: string | null;
  onClose: () => void;
}

export default function PasswordDetail({ id, type, onClose }: Props) {
  const { passwords, cryptoKey, userId, currentVault, addPassword, updatePassword, deletePassword, email } = useStore();
  const isEditing = !!id;
  const existing = isEditing ? passwords.find((p) => p.id === id) : null;
  
  let itemType = existing?.type || type || 'password';
  if (!['password', 'card', 'note', 'identity'].includes(itemType)) {
    itemType = 'password';
  }

  const [service, setService] = useState(typeof existing?.service === 'string' ? existing.service : '');
  const [username, setUsername] = useState(typeof existing?.username === 'string' ? existing.username : localStorage.getItem('last_used_username') || email || '');
  const [password, setPassword] = useState(typeof existing?.password === 'string' ? existing.password : '');
  const [url, setUrl] = useState(typeof existing?.url === 'string' ? existing.url : '');
  const [notes, setNotes] = useState(typeof existing?.notes === 'string' ? existing.notes : '');
  const [category, setCategory] = useState(existing?.category || 'Geral');
  const [isFavorite, setIsFavorite] = useState(existing?.is_favorite || false);

  // Card fields
  const [cardName, setCardName] = useState(existing?.cardName || '');
  const [cardNumber, setCardNumber] = useState(existing?.cardNumber || '');
  const [cardExpMonth, setCardExpMonth] = useState(existing?.cardExpMonth || '');
  const [cardExpYear, setCardExpYear] = useState(existing?.cardExpYear || '');
  const [cardCvv, setCardCvv] = useState(existing?.cardCvv || '');
  const [cardPin, setCardPin] = useState(existing?.cardPin || '');

  // Identity fields
  const [firstName, setFirstName] = useState(existing?.firstName || '');
  const [lastName, setLastName] = useState(existing?.lastName || '');
  const [birthDate, setBirthDate] = useState(existing?.birthDate || '');
  const [cpf, setCpf] = useState(existing?.cpf || '');
  const [rg, setRg] = useState(existing?.rg || '');
  const [address, setAddress] = useState(existing?.address || '');
  const [phone, setPhone] = useState(existing?.phone || '');

  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const strength = password ? zxcvbn(password).score : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cryptoKey || !userId) return;
    setLoading(true);

    try {
      const entryId = isEditing ? id : generateId();
      const now = Date.now();
      
      const data: DecryptedPassword = {
        id: entryId,
        vault_id: currentVault?.id,
        type: itemType as any,
        service,
        username,
        password,
        url,
        notes,
        category,
        is_favorite: isFavorite,
        created_at: existing?.created_at || now,
        updated_at: now,
        cardName, cardNumber, cardExpMonth, cardExpYear, cardCvv, cardPin,
        firstName, lastName, birthDate, cpf, rg, address, phone
      };

      const jsonStr = JSON.stringify(data);
      const { ciphertext, iv } = await encryptData(cryptoKey, jsonStr);

      const payload = {
        id: entryId,
        user_id: userId,
        vault_id: currentVault?.id || null,
        ciphertext,
        iv,
        category,
        is_favorite: isFavorite ? 1 : 0,
        created_at: existing?.created_at || now,
        updated_at: now,
      };

      const db = await getDB();
      await db.put('passwords', payload);

      if (itemType === 'password') {
        localStorage.setItem('last_used_username', username);
      }

      if (isEditing) {
        updatePassword(id, data);
      } else {
        addPassword(data);
      }
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    if (!existing || !userId) return;
    setLoading(true);
    try {
      const db = await getDB();
      const raw = await db.get('passwords', id!);
      if (raw) {
        raw.deleted_at = null;
        await db.put('passwords', raw);
      }
      updatePassword(id!, { ...existing, deleted_at: null });
      onClose();
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  const handleDeleteClick = () => {
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    if (!id) return;
    const isTrash = Boolean(existing?.deleted_at);
    
    if (!userId) return;
    
    setLoading(true);
    try {
      const db = await getDB();
      
      if (isTrash) {
        await db.delete('passwords', id);
        deletePassword(id);
      } else {
        const raw = await db.get('passwords', id);
        if (raw) {
          raw.deleted_at = Date.now();
          await db.put('passwords', raw);
        }
        if (existing) {
          updatePassword(id, { ...existing, deleted_at: Date.now() });
        }
      }
      onClose();
    } catch (err) {
      console.error(err);
      setLoading(false);
      setShowDeleteConfirm(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} at ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-emerald-500', 'bg-emerald-400'];

  const getTitle = () => {
    if (isEditing) return 'Editar Item';
    switch (itemType) {
      case 'card': return 'Novo Cartão';
      case 'note': return 'Nova Nota';
      case 'identity': return 'Nova Identidade';
      default: return 'Nova Senha';
    }
  };

  return (
    <motion.div 
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute inset-0 bg-[#1a1525] z-50 flex flex-col md:rounded-2xl"
    >
      <div className="h-16 border-b border-white/5 flex items-center justify-between px-4 sticky top-0 bg-[#1a1525]/90 backdrop-blur-md z-10">
        <h2 className="text-lg font-semibold text-zinc-100">{getTitle()}</h2>
        <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white transition-colors">
          <X size={24} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-8 pb-24">
        <form id="password-form" onSubmit={handleSave} className="space-y-5 max-w-2xl mx-auto">
          
          {/* Common Title Field */}
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-1">
              {itemType === 'card' ? 'Nome do Cartão' : itemType === 'note' ? 'Título da Nota' : itemType === 'identity' ? 'Nome da Identidade' : 'Serviço / Site'}
            </label>
            <input
              type="text"
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
              placeholder={itemType === 'card' ? 'Ex: Nubank, Itaú' : itemType === 'note' ? 'Ex: Senhas do Wi-Fi' : itemType === 'identity' ? 'Ex: Minha Identidade' : 'Ex: Google, Netflix'}
              required
            />
          </div>

          {/* PASSWORD FIELDS */}
          {itemType === 'password' && (
            <>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Usuário / Email</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  placeholder="usuario@email.com"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Senha</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl pl-4 pr-24 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                    placeholder="••••••••"
                    required
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="p-2 text-zinc-400 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(password)}
                      className="p-2 text-zinc-400 hover:text-emerald-400 transition-colors"
                    >
                      {copied ? <Check size={20} /> : <Copy size={20} />}
                    </button>
                  </div>
                </div>
                {password && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden flex gap-1">
                      {[0, 1, 2, 3].map((i) => (
                        <div 
                          key={i} 
                          className={`flex-1 h-full ${i <= strength ? strengthColors[strength] : 'bg-transparent'} transition-colors duration-300`} 
                        />
                      ))}
                    </div>
                    <span className="text-xs text-zinc-500 w-12 text-right">
                      {['Fraca', 'Fraca', 'Média', 'Forte', 'Segura'][strength]}
                    </span>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">URL (Opcional)</label>
                <div className="relative">
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all pr-12"
                    placeholder="https://"
                  />
                  {url && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetUrl = url.startsWith('http') ? url : `https://${url}`;
                        window.open(targetUrl, '_blank', 'noopener,noreferrer');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-zinc-400 hover:text-emerald-400 transition-colors"
                      title="Abrir Site"
                    >
                      <ExternalLink size={20} />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* CARD FIELDS */}
          {itemType === 'card' && (
            <>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Nome do Titular</label>
                <input
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  placeholder="Nome impresso no cartão"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Número do Cartão</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl pl-4 pr-24 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                    placeholder="0000 0000 0000 0000"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="p-2 text-zinc-400 hover:text-white transition-colors">
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                    <button type="button" onClick={() => copyToClipboard(cardNumber)} className="p-2 text-zinc-400 hover:text-emerald-400 transition-colors">
                      {copied ? <Check size={20} /> : <Copy size={20} />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-zinc-400 mb-1">Mês</label>
                    <input
                      type="text"
                      maxLength={2}
                      value={cardExpMonth}
                      onChange={(e) => setCardExpMonth(e.target.value)}
                      className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all text-center"
                      placeholder="MM"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-zinc-400 mb-1">Ano</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={cardExpYear}
                      onChange={(e) => setCardExpYear(e.target.value)}
                      className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all text-center"
                      placeholder="AAAA"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-zinc-400 mb-1">CVV</label>
                    <input
                      type={showPassword ? "text" : "password"}
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all text-center"
                      placeholder="123"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-zinc-400 mb-1">PIN</label>
                    <input
                      type={showPassword ? "text" : "password"}
                      maxLength={6}
                      value={cardPin}
                      onChange={(e) => setCardPin(e.target.value)}
                      className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all text-center"
                      placeholder="****"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* IDENTITY FIELDS */}
          {itemType === 'identity' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">Nome</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">Sobrenome</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">CPF</label>
                  <input
                    type="text"
                    value={cpf}
                    onChange={(e) => setCpf(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                    placeholder="000.000.000-00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">RG</label>
                  <input
                    type="text"
                    value={rg}
                    onChange={(e) => setRg(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">Data de Nasc.</label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">Telefone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Endereço</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                />
              </div>
            </>
          )}

          {/* COMMON FIELDS */}
          <div className="grid grid-cols-[7fr_3fr] gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Categoria</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                placeholder="Geral"
              />
            </div>
            <div className="flex items-center justify-center pt-6">
              <label className="flex items-center gap-2 cursor-pointer text-zinc-300 hover:text-white transition-colors text-sm">
                <input
                  type="checkbox"
                  checked={isFavorite}
                  onChange={(e) => setIsFavorite(e.target.checked)}
                  className="w-5 h-5 rounded border-emerald-500/30 text-emerald-500 focus:ring-emerald-500/50 bg-emerald-500/10 shrink-0"
                />
                <span className="truncate">Favorito</span>
              </label>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-1">
              {itemType === 'note' ? 'Nota' : 'Observações'}
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all resize-none ${itemType === 'note' ? 'h-96' : 'h-24'}`}
              placeholder="Anotações adicionais..."
            />
          </div>

          {isEditing && existing && (
            <div className="mt-4 bg-[#241d35] rounded-xl border border-white/5 p-3 space-y-2">
              <div className="flex items-center gap-3 text-xs">
                <Wand2 size={14} className="text-zinc-400 shrink-0" />
                <div className="flex-1 flex justify-between items-center">
                  <div className="text-zinc-300">Último preenchimento autom.</div>
                  <div className="text-zinc-500">Nunca</div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <Edit2 size={14} className="text-zinc-400 shrink-0" />
                <div className="flex-1 flex justify-between items-center">
                  <div className="text-zinc-300">Última modificação</div>
                  <div className="text-zinc-500">{formatDate(existing.updated_at)}</div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <Zap size={14} className="text-zinc-400 shrink-0" />
                <div className="flex-1 flex justify-between items-center">
                  <div className="text-zinc-300">Criado</div>
                  <div className="text-zinc-500">{formatDate(existing.created_at)}</div>
                </div>
              </div>
            </div>
          )}
        </form>
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-white/5 flex items-center gap-3 bg-[#1a1525]/90 backdrop-blur-md z-20">
        {isEditing && (
          <button
            type="button"
            onClick={handleDeleteClick}
            disabled={loading}
            className="p-3.5 text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded-xl transition-colors"
            title="Excluir"
          >
            <Trash2 size={24} />
          </button>
        )}
        {Boolean(existing?.deleted_at) && (
          <button
            type="button"
            onClick={handleRestore}
            disabled={loading}
            className="p-3.5 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-400/10 rounded-xl transition-colors"
            title="Restaurar da Lixeira"
          >
            <RefreshCcw size={24} />
          </button>
        )}
        <button
          type="submit"
          form="password-form"
          disabled={loading || Boolean(existing?.deleted_at)}
          className={`flex-1 ${existing?.deleted_at ? 'bg-zinc-600/50 text-zinc-400 cursor-not-allowed' : 'bg-indigo-500 hover:bg-indigo-600 text-white'} font-semibold rounded-xl px-4 py-3.5 transition-colors flex items-center justify-center gap-2`}
        >
          <Save size={20} />
          {loading ? 'Salvando...' : 'Salvar'}
        </button>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[#241d35] border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-xl font-bold text-white mb-2">
              {existing?.deleted_at ? 'Excluir Permanentemente' : 'Mover para Lixeira'}
            </h3>
            <p className="text-zinc-400 mb-6">
              {existing?.deleted_at 
                ? 'Esta ação não pode ser desfeita. O item será apagado para sempre.' 
                : 'Este item será movido para a lixeira e você poderá restaurá-lo mais tarde.'}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white transition-colors font-medium"
              >
                {existing?.deleted_at ? 'Excluir' : 'Mover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
