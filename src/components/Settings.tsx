import React, { useState, useRef } from 'react';
import { useStore } from '../store/useStore';
import { X, Shield, Upload, Check, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { generateId, encryptData, bufferToHex } from '../lib/crypto';
import { getDB } from '../lib/db';
import { DecryptedPassword } from '../types';
import * as openpgp from 'openpgp';
import Papa from 'papaparse';

interface Props {
  onClose: () => void;
}

export default function Settings({ onClose }: Props) {
  const [activeTab, setActiveTab] = useState<'display' | 'import' | 'export'>('display');
  const { showFavicons, setShowFavicons, passwords, cryptoKey, userId, email, currentVault, addPassword, updatePassword } = useStore();
  const [exportFormat, setExportFormat] = useState('pgp');
  const [exportPassword, setExportPassword] = useState('');
  const [showExportPassword, setShowExportPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [showPgpPrompt, setShowPgpPrompt] = useState(false);
  const [pgpPassword, setPgpPassword] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [biometryEnabled, setBiometryEnabled] = useState(() => 
    email ? localStorage.getItem(`biometry_key_for_${email}`) !== null : false
  );

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  React.useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const showStatus = (type: 'success' | 'error', message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 5000);
  };

  const handleToggleBiometry = async (enabled: boolean) => {
    if (!email || !cryptoKey) return;

    if (enabled) {
      if (window.self !== window.top) {
        showStatus('error', 'Por segurança, a biometria não pode ser ativada dentro deste painel de chat. Clique no link do app (ou "Abrir em nova aba" no canto superior direito) para abrir diretamente.');
        return;
      }
      if (!window.PublicKeyCredential) {
        showStatus('error', 'Biometria não suportada neste dispositivo/navegador.');
        return;
      }
      try {
        const isAvailable = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (!isAvailable) {
          showStatus('error', 'Nenhuma biometria (ex: Face ID/Touch ID) configurada neste dispositivo ou bloqueada pelo navegador.');
          return;
        }

        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);
        const cred = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { id: window.location.hostname, name: 'Cofre Pessoal' },
            user: {
              id: new TextEncoder().encode(userId || email),
              name: email,
              displayName: email
            },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 }
            ],
            authenticatorSelection: {
              userVerification: 'preferred'
            },
            timeout: 60000
          }
        });

        if (cred) {
          const rawKey = await window.crypto.subtle.exportKey('raw', cryptoKey);
          localStorage.setItem(`biometry_key_for_${email}`, bufferToHex(rawKey));
          setBiometryEnabled(true);
          showStatus('success', 'Biometria ativada com sucesso!');
        }
      } catch (err: any) {
        console.error('Erro na biometria:', err);
        if (err.name === 'SecurityError' || err.message?.includes('feature') || err.message?.includes('policy')) {
          showStatus('error', 'Erro de permissão: a biometria está bloqueada dentro deste painel (iframe). Por favor, abra o app diretamente em uma nova guia.');
        } else if (err.name === 'NotAllowedError') {
          showStatus('error', 'Cancelado pelo usuário ou acesso biométrico bloqueado.');
        } else {
          showStatus('error', `Falha ao registrar biometria: ${err.message}`);
        }
        return;
      }
    } else {
      localStorage.removeItem(`biometry_key_for_${email}`);
      setBiometryEnabled(false);
      showStatus('success', 'Biometria desativada com sucesso.');
    }
  };

  const processImportedData = async (importedData: any[]) => {
    if (!cryptoKey || !userId) return;
    
    setImporting(true);
    let count = 0;
    try {
      if (Array.isArray(importedData)) {
        for (const item of importedData) {
          const entryId = generateId();
          const now = Date.now();
          
          let rawUsername = item.username || item.email || item.login_username || '';
          let rawPassword = item.password || item.login_password || '';
          let rawUrl = item.url || item.website || item.login_uri || '';
          
          if (item.login && typeof item.login === 'object') {
            rawUsername = item.login.username || rawUsername;
            rawPassword = item.login.password || rawPassword;
            if (Array.isArray(item.login.uris) && item.login.uris.length > 0) {
              rawUrl = item.login.uris[0].uri || rawUrl;
            }
          } else if (typeof item.login === 'string') {
            rawUsername = item.login || rawUsername;
          }

          let extractedType = 'password';
          if (item.type === 'note' || item.type === 2) extractedType = 'note';
          if (item.type === 'card' || item.type === 3) extractedType = 'card';
          if (item.type === 'identity' || item.type === 4) extractedType = 'identity';

          const serviceName = item.service || item.name || item.title || item.folder || 'Imported Service';

          let existingItem = null;
          if (extractedType === 'password') {
            existingItem = passwords.find(p => p.type === extractedType && p.service === serviceName && p.username === rawUsername);
          } else {
            existingItem = passwords.find(p => p.type === extractedType && p.service === serviceName);
          }

          const actualEntryId = existingItem ? existingItem.id : entryId;

          const data: DecryptedPassword = {
            id: actualEntryId,
            vault_id: currentVault?.id,
            type: extractedType as any,
            service: serviceName,
            username: rawUsername,
            password: rawPassword,
            url: rawUrl,
            notes: item.notes || item.note || '',
            category: item.category || item.folder || 'Imported',
            is_favorite: Boolean(item.is_favorite || item.favorite || item.favorite === 'yes'),
            created_at: existingItem ? existingItem.created_at : now,
            updated_at: now,
          };

          const jsonStr = JSON.stringify(data);
          const { ciphertext, iv } = await encryptData(cryptoKey, jsonStr);

          const payload = {
            id: actualEntryId,
            user_id: userId,
            vault_id: currentVault?.id || null,
            ciphertext,
            iv,
            category: data.category,
            is_favorite: data.is_favorite ? 1 : 0,
            created_at: existingItem ? existingItem.created_at : now,
            updated_at: now,
          };

          const db = await getDB();
          await db.put('passwords', payload);
          if (existingItem) {
            updatePassword(data.id, data);
          } else {
            addPassword(data);
          }
          count++;
        }
        showStatus('success', `${count} itens importados com sucesso!`);
      } else {
        showStatus('error', 'Formato de arquivo inválido. Esperado um array de itens.');
      }
    } catch (err) {
      console.error('Erro ao importar:', err);
      showStatus('error', 'Erro ao processar o arquivo. Verifique se o formato está correto.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = async () => {
    let dataStr = '';
    let mimeType = 'text/plain';
    let extension = exportFormat;

    try {
      if (exportFormat === 'json') {
        dataStr = JSON.stringify(passwords, null, 2);
        mimeType = 'application/json';
      } else if (exportFormat === 'csv') {
        const exportData = passwords.map(p => ({
          service: p.service,
          username: p.username,
          password: p.password,
          url: p.url,
          notes: p.notes,
          category: p.category,
          type: p.type,
          favorite: p.is_favorite ? 'yes' : 'no'
        }));
        dataStr = Papa.unparse(exportData);
        mimeType = 'text/csv';
      } else if (exportFormat === 'pgp') {
        if (!exportPassword) {
          showStatus('error', 'Por favor, insira uma frase secreta para exportar em PGP.');
          return;
        }
        const jsonStr = JSON.stringify(passwords, null, 2);
        const message = await openpgp.createMessage({ text: jsonStr });
        dataStr = (await openpgp.encrypt({
          message,
          passwords: [exportPassword],
          format: 'armored'
        })) as string;
        mimeType = 'application/octet-stream';
      }

      const fileName = `cofre-export-${new Date().toISOString().split('T')[0]}.${extension}`;

      // Verifica se o navegador suporta a API de escolha de pasta
      const supportsPicker = 'showSaveFilePicker' in window;

      if (supportsPicker) {
        try {
          // Solicita explicitamente a abertura do "Salvar Como"
          const handle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [{
              description: `Backup do Cofre (.${extension})`,
              accept: { [mimeType]: [`.${extension}`] }
            }]
          });
          
          showStatus('success', 'Salvando no local escolhido...');
          const writable = await handle.createWritable();
          await writable.write(dataStr);
          await writable.close();
          showStatus('success', 'Backup guardado com sucesso!');
          return;
        } catch (err: any) {
          if (err.name === 'AbortError') {
            showStatus('error', 'Operação cancelada pelo usuário.');
            return;
          }
          console.warn('Falha no seletor, tentando download alternativo...', err);
        }
      }

      // Fallback: Download tradicional na pasta padrão
      const blob = new Blob([dataStr], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      
      if (!supportsPicker) {
        showStatus('error', 'Seu navegador não suporta escolha de pasta. O arquivo foi para Downloads.');
      } else {
        showStatus('success', 'Exportado para a pasta de Downloads padrão.');
      }
    } catch (err) {
      console.error('Erro ao exportar:', err);
      showStatus('error', 'Erro crítico ao gerar exportação.');
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !cryptoKey || !userId) return;

    try {
      const text = await file.text();
      
      if (file.name.endsWith('.pgp')) {
        setPendingText(text);
        setShowPgpPrompt(true);
        return;
      } else if (file.name.endsWith('.csv')) {
        const result = Papa.parse(text, { header: true, skipEmptyLines: true });
        processImportedData(result.data as any[]);
      } else if (file.name.endsWith('.json')) {
        processImportedData(JSON.parse(text));
      } else {
        showStatus('error', 'Formato não suportado. Use JSON, CSV ou PGP.');
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    } catch (err) {
      console.error('Erro ao ler arquivo:', err);
      showStatus('error', 'Erro ao abrir o arquivo.');
    }
  };

  const handlePgpDecrypt = async () => {
    if (!pgpPassword || !pendingText) return;
    
    setImporting(true);
    try {
      const message = await openpgp.readMessage({ armoredMessage: pendingText });
      const { data: decrypted } = await openpgp.decrypt({
        message,
        passwords: [pgpPassword],
        format: 'utf8'
      });
      const importedData = JSON.parse(decrypted as string);
      processImportedData(importedData);
      setShowPgpPrompt(false);
      setPgpPassword('');
      setPendingText('');
    } catch (err) {
      showStatus('error', 'Senha incorreta ou arquivo PGP inválido.');
    } finally {
      setImporting(false);
    }
  };

  const providers = [
    { name: '1Password', formats: '1pux, 1pif, zip', color: 'bg-blue-500' },
    { name: 'Apple Passwords', formats: 'csv', color: 'bg-zinc-300 text-black' },
    { name: 'Bitwarden', formats: 'json, zip', color: 'bg-blue-600' },
    { name: 'Brave', formats: 'csv', color: 'bg-orange-500' },
    { name: 'Chrome', formats: 'csv', color: 'bg-green-500' },
    { name: 'Dashlane', formats: 'zip, csv', color: 'bg-teal-600' },
    { name: 'Edge', formats: 'csv', color: 'bg-blue-400' },
    { name: 'Enpass', formats: 'json', color: 'bg-indigo-500' },
    { name: 'Firefox', formats: 'csv', color: 'bg-orange-600' },
    { name: 'Kaspersky', formats: 'txt', color: 'bg-emerald-600' },
    { name: 'KeePass', formats: 'xml', color: 'bg-blue-300 text-black' },
    { name: 'Keeper', formats: 'json', color: 'bg-yellow-500 text-black' },
    { name: 'LastPass', formats: 'csv', color: 'bg-red-600' },
    { name: 'NordPass', formats: 'csv', color: 'bg-zinc-800' },
    { name: 'Proton Pass', formats: 'zip, pgp, csv', color: 'bg-purple-600' },
    { name: 'Roboform', formats: 'csv', color: 'bg-green-600' },
    { name: 'Safari', formats: 'csv', color: 'bg-blue-500' },
    { name: 'Generic CSV', formats: 'csv', color: 'bg-zinc-600' },
  ];

  return (
    <motion.div 
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute inset-0 bg-[#1a1525] z-40 flex flex-col"
    >
      <div className="h-16 border-b border-white/5 flex items-center justify-between px-4 sticky top-0 bg-[#1a1525]/90 backdrop-blur-md z-10">
        <h2 className="text-lg font-semibold text-zinc-100">Configurações</h2>
        <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white transition-colors">
          <X size={24} />
        </button>
      </div>

      <div className="flex border-b border-white/5">
        <button 
          onClick={() => setActiveTab('display')}
          className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'display' ? 'border-[#b4b4ff] text-[#b4b4ff]' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
        >
          Exibição
        </button>
        <button 
          onClick={() => setActiveTab('import')}
          className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'import' ? 'border-[#b4b4ff] text-[#b4b4ff]' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
        >
          Importar
        </button>
        <button 
          onClick={() => setActiveTab('export')}
          className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'export' ? 'border-[#b4b4ff] text-[#b4b4ff]' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
        >
          Exportar
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-24">
        {activeTab === 'display' && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-zinc-100 mb-4">Exibição</h3>
            <div className="bg-[#241d35] rounded-2xl p-4 border border-white/5">
              <label className="flex items-start gap-4 cursor-pointer">
                <div className="pt-1">
                  <input
                    type="checkbox"
                    checked={showFavicons}
                    onChange={(e) => setShowFavicons(e.target.checked)}
                    className="w-5 h-5 rounded border-emerald-500/30 text-emerald-500 focus:ring-emerald-500/50 bg-emerald-500/10"
                  />
                </div>
                <div>
                  <div className="font-medium text-zinc-100">Mostrar favicons do site</div>
                  <div className="text-sm text-zinc-400 mt-1">
                    O aplicativo exibirá o favicon do item através de um serviço de proxy de imagem.
                  </div>
                </div>
              </label>
            </div>

            <h3 className="text-lg font-semibold text-zinc-100 mb-4 mt-8">Aplicativo</h3>
            <div className="bg-[#241d35] rounded-2xl p-4 border border-white/5 space-y-4">
              <div>
                <div className="font-medium text-zinc-100">Instalar Aplicativo App</div>
                <div className="text-sm text-zinc-400 mt-1">
                  Instale o Cofre no seu dispositivo para acesso rápido, offline e suporte completo no Android/iOS.
                </div>
              </div>
              {deferredPrompt ? (
                <button
                  onClick={handleInstallClick}
                  className="px-4 py-2 rounded-lg font-medium text-sm transition-colors bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30"
                >
                  Instalar agora
                </button>
              ) : (
                <div className="text-sm text-zinc-500 px-4 py-2 border border-white/5 rounded-lg inline-block">
                  {window.matchMedia('(display-mode: standalone)').matches 
                    ? 'App já está instalado.' 
                    : 'Instalação indisponível ou já instalado.'}
                </div>
              )}
            </div>

            <h3 className="text-lg font-semibold text-zinc-100 mb-4 mt-8">Segurança</h3>
            <div className="bg-[#241d35] rounded-2xl p-4 border border-white/5 space-y-4">
              <div>
                <div className="font-medium text-zinc-100">Desbloqueio Biométrico</div>
                <div className="text-sm text-zinc-400 mt-1">
                  Permite usar Face ID, Touch ID ou a senha da tela do celular para acessar o cofre rapidamente.
                </div>
              </div>
              <button
                onClick={() => handleToggleBiometry(!biometryEnabled)}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  biometryEnabled 
                    ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30' 
                    : 'bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 border border-indigo-500/30'
                }`}
              >
                {biometryEnabled ? 'Desativar Biometria' : 'Ativar Biometria'}
              </button>
            </div>

            <h3 className="text-lg font-semibold text-zinc-100 mb-4 mt-8">Conta</h3>
            <div className="bg-[#241d35] rounded-2xl p-4 border border-white/5">
              <button 
                onClick={() => useStore.getState().logout()}
                className="w-full flex items-center justify-center gap-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 p-3 rounded-xl transition-colors font-medium"
              >
                Sair da Conta
              </button>
            </div>
          </div>
        )}

        {activeTab === 'import' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Importar</h3>
              <p className="text-sm text-zinc-400 italic">
                Para migrar dados de outro gerenciador de senhas, acesse o gerenciador de senhas, exporte seus dados e faça o envio deles para cá. Depois que seus dados forem importados, exclua o arquivo exportado.
              </p>
            </div>

            <div className="border-t border-white/5 pt-4">
              <h4 className="text-sm font-semibold text-zinc-100 mb-4">Selecione o seu gerenciador de senhas</h4>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                accept=".json,.csv,.txt,.xml,.zip"
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {providers.map((p) => (
                  <button 
                    key={p.name} 
                    onClick={handleImportClick}
                    disabled={importing}
                    className="bg-[#241d35] border border-white/5 hover:border-white/20 rounded-xl p-4 flex flex-col items-center justify-center gap-2 transition-all group disabled:opacity-50"
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${p.color} shadow-lg`}>
                      {importing ? <Upload size={16} className="text-white animate-bounce" /> : <Shield size={16} className="text-white" />}
                    </div>
                    <div className="text-center">
                      <div className="text-sm font-medium text-zinc-100 group-hover:text-white">{p.name}</div>
                      <div className="text-xs text-zinc-500">{p.formats}</div>
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-6 text-center">
                <a href="#" className="text-sm text-[#b4b4ff] hover:underline">Seu gerenciador de senhas não está aqui? Solicite.</a>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-zinc-100 mb-4">Exportar</h3>
            
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-zinc-100">Formato do arquivo</h4>
              <div className="space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="format"
                    value="pgp"
                    checked={exportFormat === 'pgp'}
                    onChange={(e) => setExportFormat(e.target.value)}
                    className="w-4 h-4 text-emerald-500 bg-emerald-500/10 border-emerald-500/30 focus:ring-emerald-500/50"
                  />
                  <span className="text-zinc-200">Criptografado por PGP (recomendado)</span>
                </label>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="format"
                    value="json"
                    checked={exportFormat === 'json'}
                    onChange={(e) => setExportFormat(e.target.value)}
                    className="w-4 h-4 text-emerald-500 bg-emerald-500/10 border-emerald-500/30 focus:ring-emerald-500/50"
                  />
                  <span className="text-zinc-200">Arquivo JSON</span>
                </label>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="format"
                    value="csv"
                    checked={exportFormat === 'csv'}
                    onChange={(e) => setExportFormat(e.target.value)}
                    className="w-4 h-4 text-emerald-500 bg-emerald-500/10 border-emerald-500/30 focus:ring-emerald-500/50"
                  />
                  <span className="text-zinc-200">CSV</span>
                </label>
              </div>
            </div>

            <div className="border-t border-white/5 pt-6 space-y-2">
              <h4 className="text-sm font-semibold text-zinc-100">Frase secreta</h4>
              <p className="text-xs text-zinc-400 italic">
                O arquivo exportado será criptografado usando PGP e exigirá uma frase secreta forte.
              </p>
              <div className="relative mt-2">
                <input
                  type={showExportPassword ? "text" : "password"}
                  value={exportPassword}
                  onChange={(e) => setExportPassword(e.target.value)}
                  className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl pl-4 pr-12 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowExportPassword(!showExportPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white transition-colors"
                >
                  <span className="text-xs font-bold px-2 py-1 bg-white/10 rounded">👁</span>
                </button>
              </div>
            </div>

            <button
              onClick={handleExport}
              className="w-full bg-[#2a223f] hover:bg-[#3a2f55] text-zinc-300 font-medium rounded-xl px-4 py-3 transition-colors mt-6 flex flex-col items-center gap-1"
            >
              <span>Exportar Dados</span>
              <span className="text-[10px] opacity-50 font-normal">Abrirá um diálogo para escolher o local</span>
            </button>
          </div>
        )}
      </div>

      <AnimatePresence>
        {status && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`fixed bottom-24 left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 z-50 backdrop-blur-md border ${
              status.type === 'success' 
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' 
                : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
            }`}
          >
            {status.type === 'success' ? <Check size={20} /> : <AlertCircle size={20} />}
            <span className="font-medium whitespace-nowrap">{status.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPgpPrompt && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#241d35] border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl"
            >
              <h3 className="text-xl font-bold text-white mb-2">Descriptografar PGP</h3>
              <p className="text-zinc-400 mb-4 text-sm">
                Este arquivo está protegido. Insira a frase secreta para continuar com a importação.
              </p>
              <input
                type="password"
                value={pgpPassword}
                onChange={(e) => setPgpPassword(e.target.value)}
                autoFocus
                className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all mb-6"
                placeholder="Frase secreta..."
              />
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowPgpPrompt(false);
                    setPgpPassword('');
                    setPendingText('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors font-medium text-sm"
                >
                  Cancelar
                </button>
                <button
                  onClick={handlePgpDecrypt}
                  disabled={importing || !pgpPassword}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white transition-colors font-medium text-sm flex items-center justify-center gap-2"
                >
                  {importing ? <Loader2 size={16} className="animate-spin" /> : 'Importar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
