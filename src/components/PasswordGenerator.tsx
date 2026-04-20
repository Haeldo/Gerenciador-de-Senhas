import React, { useState, useEffect } from 'react';
import { X, Copy, RefreshCw, Check } from 'lucide-react';
import { motion } from 'motion/react';
import zxcvbn from 'zxcvbn';

interface Props {
  onClose: () => void;
}

export default function PasswordGenerator({ onClose }: Props) {
  const [length, setLength] = useState(16);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const generatePassword = () => {
    let charset = '';
    if (uppercase) charset += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (lowercase) charset += 'abcdefghijklmnopqrstuvwxyz';
    if (numbers) charset += '0123456789';
    if (symbols) charset += '!@#$%^&*()_+~`|}{[]:;?><,./-=';

    if (charset === '') {
      setPassword('');
      return;
    }

    let newPassword = '';
    const randomValues = new Uint32Array(length);
    window.crypto.getRandomValues(randomValues);

    for (let i = 0; i < length; i++) {
      newPassword += charset[randomValues[i] % charset.length];
    }
    setPassword(newPassword);
  };

  useEffect(() => {
    generatePassword();
  }, [length, uppercase, lowercase, numbers, symbols]);

  const copyToClipboard = () => {
    if (!password) return;
    navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    setTimeout(() => {
      navigator.clipboard.readText().then(text => {
        if (text === password) navigator.clipboard.writeText('');
      }).catch(() => {});
    }, 10000);
  };

  const strength = password ? zxcvbn(password).score : 0;
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-emerald-500', 'bg-emerald-400'];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md bg-[#1a1525] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-100">Gerador de Senhas</h2>
          <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-5 space-y-6">
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 relative group">
            <div className="font-mono text-xl text-center text-zinc-100 break-all pr-10">
              {password || 'Selecione opções'}
            </div>
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col gap-1">
              <button
                onClick={copyToClipboard}
                className="p-2 text-zinc-400 hover:text-emerald-400 transition-colors"
                title="Copiar"
              >
                {copied ? <Check size={20} /> : <Copy size={20} />}
              </button>
            </div>
          </div>

          {password && (
            <div className="flex items-center gap-2">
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

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-zinc-400">Comprimento</span>
                <span className="text-emerald-400 font-mono">{length}</span>
              </div>
              <input
                type="range"
                min="8"
                max="64"
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <label className="flex items-center gap-3 cursor-pointer text-zinc-300 hover:text-white transition-colors">
                <input
                  type="checkbox"
                  checked={uppercase}
                  onChange={(e) => setUppercase(e.target.checked)}
                  className="w-5 h-5 rounded border-emerald-500/30 text-emerald-500 focus:ring-emerald-500/50 bg-emerald-500/10"
                />
                A-Z
              </label>
              <label className="flex items-center gap-3 cursor-pointer text-zinc-300 hover:text-white transition-colors">
                <input
                  type="checkbox"
                  checked={lowercase}
                  onChange={(e) => setLowercase(e.target.checked)}
                  className="w-5 h-5 rounded border-emerald-500/30 text-emerald-500 focus:ring-emerald-500/50 bg-emerald-500/10"
                />
                a-z
              </label>
              <label className="flex items-center gap-3 cursor-pointer text-zinc-300 hover:text-white transition-colors">
                <input
                  type="checkbox"
                  checked={numbers}
                  onChange={(e) => setNumbers(e.target.checked)}
                  className="w-5 h-5 rounded border-emerald-500/30 text-emerald-500 focus:ring-emerald-500/50 bg-emerald-500/10"
                />
                0-9
              </label>
              <label className="flex items-center gap-3 cursor-pointer text-zinc-300 hover:text-white transition-colors">
                <input
                  type="checkbox"
                  checked={symbols}
                  onChange={(e) => setSymbols(e.target.checked)}
                  className="w-5 h-5 rounded border-emerald-500/30 text-emerald-500 focus:ring-emerald-500/50 bg-emerald-500/10"
                />
                !@#$
              </label>
            </div>
          </div>

          <button
            onClick={generatePassword}
            className="w-full bg-white/5 hover:bg-white/10 text-white font-semibold rounded-xl px-4 py-3.5 transition-colors flex items-center justify-center gap-2"
          >
            <RefreshCw size={20} /> Gerar Nova Senha
          </button>
        </div>
      </motion.div>
    </div>
  );
}
