import React, { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { deriveKey, hashKeyForAuth, hashWithSalt } from '../lib/crypto';
import { getDB } from '../lib/db';
import { Loader2, Eye, EyeOff, User, ChevronDown, Fingerprint } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  onGoToSetup: () => void;
}

export default function Login({ onGoToSetup }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { setAuth } = useStore();
  const [rememberedEmail, setRememberedEmail] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('vault_email');
    if (saved) {
      setRememberedEmail(saved);
      setEmail(saved);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const db = await getDB();
      const user = await db.getFromIndex('users', 'by-email', email);
      if (!user) {
        throw new Error('Usuário não encontrado ou senha incorreta.');
      }
      const salt = user.master_salt;

      const key = await deriveKey(password, salt);
      const authHash = await hashKeyForAuth(key);

      const derivedHash = await hashWithSalt(authHash, user.server_salt);

      if (derivedHash !== user.master_hash) {
        throw new Error('Senha incorreta.');
      }

      localStorage.setItem('vault_email', email);
      setAuth(true, key, user.id, email);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClearSession = () => {
    localStorage.removeItem('vault_email');
    setRememberedEmail(null);
    setEmail('');
    setPassword('');
  };

  const handleBiometricLogin = async () => {
    try {
      if (window.self !== window.top) {
        setError('Por segurança, a biometria não pode ser usada dentro deste painel de chat. Abra o app em uma nova guia pelo link e faça login.');
        return;
      }

      const emailToUse = rememberedEmail || email;
      if (!emailToUse) {
        setError('Insira seu e-mail para usar a biometria.');
        return;
      }

      const storedKeyHex = localStorage.getItem(`biometry_key_for_${emailToUse}`);
      if (!storedKeyHex) {
        setError('Biometria não ativada. Faça login com senha e ative-a nas Configurações.');
        return;
      }

      if (!window.PublicKeyCredential) {
        setError('Seu dispositivo não suporta biometria na web.');
        return;
      }

      const isAvailable = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!isAvailable) {
        setError('Nenhuma biometria (Face ID/Touch ID) configurada ou acesso bloqueado.');
        return;
      }

      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      
      const cred = await navigator.credentials.get({
        publicKey: {
          challenge: challenge,
          rpId: window.location.hostname,
          timeout: 60000,
          userVerification: "preferred"
        }
      });

      if (cred) {
        setLoading(true);
        import('../lib/crypto').then(async ({ hexToBuffer }) => {
          try {
            const keyBuffer = hexToBuffer(storedKeyHex);
            const cryptoKey = await window.crypto.subtle.importKey(
              'raw',
              keyBuffer,
              { name: "AES-GCM" },
              true,
              ["encrypt", "decrypt"]
            );

            const db = await getDB();
            const user = await db.getFromIndex('users', 'by-email', emailToUse);
            if (!user) throw new Error("Usuário não encontrado.");

            localStorage.setItem('vault_email', emailToUse);
            setAuth(true, cryptoKey, user.id, emailToUse);
          } catch (e: any) {
            setError('Falha ao restaurar sessão: ' + e.message);
            setLoading(false);
          }
        });
      }
    } catch (err: any) {
      console.error('Erro na autenticação biométrica:', err);
      if (err.name === 'SecurityError' || err.message?.includes('feature') || err.message?.includes('policy')) {
        setError('Erro de permissão: a biometria foi bloqueada por estar dentro de um painel de visualização (iframe). Abra o app diretamente em uma nova aba.');
      } else if (err.name === 'NotAllowedError') {
        return;
      } else {
        setError('Falha na autenticação biométrica: ' + err.message);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#14101e] flex items-center justify-center p-4 font-sans text-zinc-100">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md p-8"
      >
        <div className="flex flex-col items-center mb-8">
          <h1 className="text-3xl font-bold tracking-tight mb-2">Desbloquear Cofre</h1>
          <p className="text-zinc-400 text-sm text-center">
            Desbloqueie o cofre com sua senha mestra
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          {rememberedEmail ? (
            <div className="flex items-center justify-center gap-2 text-zinc-300 mb-6">
              <User size={18} />
              <span className="font-medium">{rememberedEmail}</span>
              <ChevronDown size={16} className="text-zinc-500" />
            </div>
          ) : (
            <div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-full px-6 py-4 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                placeholder="E-mail"
                required
              />
            </div>
          )}

          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-full pl-6 pr-14 py-4 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all tracking-widest"
              placeholder="••••••••••"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>

          {error && <p className="text-red-400 text-sm text-center">{error}</p>}

          <div className="space-y-3">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#b4b4ff] hover:bg-[#a0a0ff] text-[#14101e] font-bold rounded-full px-4 py-4 transition-colors flex items-center justify-center"
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : 'Continuar'}
            </button>

            <button
              type="button"
              onClick={handleBiometricLogin}
              className="w-full bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-bold rounded-full px-4 py-4 transition-colors flex items-center justify-center gap-2"
            >
              <Fingerprint size={20} />
              Usar Biometria
            </button>
          </div>
        </form>

        <div className="mt-8 flex flex-col items-center gap-4">
          <button 
            onClick={handleClearSession}
            className="text-sm text-zinc-400 hover:text-white transition-colors font-medium"
          >
            Encerrar sessão
          </button>
          
          {!rememberedEmail && (
            <button 
              onClick={onGoToSetup}
              className="text-sm text-[#b4b4ff] hover:text-[#a0a0ff] transition-colors"
            >
              Não tem uma conta? Criar agora
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
