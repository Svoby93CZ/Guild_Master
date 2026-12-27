import React, { useRef, useState } from 'react';
import { Copy, Download, FlaskConical, Link2, RotateCcw, Save, Settings, Smartphone, Upload } from 'lucide-react';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import Modal from './ui/Modal';
import { buttonClass, sectionTitleClass } from './ui/styles';
import { cn } from '../lib/utils';
import { usePwa } from '../pwa';
import { SaveImportError, decodeSave, encodeSaveCode, serializeCompactSave, serializeSave } from '../game/save';
import { formatNumber } from '../game/text';
import { SaveData } from '../types';

interface Props {
  onClose: () => void;
}

const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** Popis savu do potvrzovacího dialogu. */
const describeSave = (data: SaveData) => {
  const heroes = Array.isArray(data.heroes) ? data.heroes : [];
  const best = heroes.reduce((max, h) => Math.max(max, h?.level ?? 1), 1);
  const saved = typeof data.savedAt === 'number' ? new Date(data.savedAt).toLocaleString('cs-CZ') : 'neznámo kdy';
  return `${heroes.length} hrdinů (nejvýš úroveň ${best}), ${formatNumber(data.gold ?? 0)} zlata, uloženo ${saved}.`;
};

export default function SettingsModal({ onClose }: Props) {
  const { gameState, saveNow, importSave, resetGame, setSetting } = useGame();
  const { confirm, notify } = useFeedback();
  const pwa = usePwa();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const save = () => {
    const ok = saveNow();
    notify(ok ? 'Hra je uložená.' : 'Uložení selhalo – úložiště prohlížeče je plné nebo nedostupné.', ok ? 'success' : 'error');
  };

  const makeCode = () => encodeSaveCode(serializeCompactSave(gameState));

  const copyCode = async () => {
    setBusy(true);
    try {
      const text = await makeCode();
      setCode(text);
      notify(await copyText(text) ? 'Kód postupu je ve schránce. Vložte ho na druhém zařízení.' : 'Kód je níže – zkopírujte ho ručně.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const shareLink = async () => {
    setBusy(true);
    try {
      const link = `${window.location.origin}${window.location.pathname}#import=${await makeCode()}`;
      const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
      if (nav.share) {
        try {
          await nav.share({ title: 'Guild Master – můj postup', url: link });
          return;
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
        }
      }
      notify(await copyText(link) ? 'Odkaz je ve schránce. Otevřete ho na druhém zařízení.' : 'Odkaz se nepodařilo zkopírovat.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const downloadFile = () => {
    const blob = new Blob([serializeSave(gameState)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guild-master-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const runImport = async (input: string) => {
    try {
      const data = await decodeSave(input);
      const ok = await confirm({
        title: 'Nahrát postup?',
        message: <>
          <p>{describeSave(data)}</p>
          <p className="mt-2 text-slate-400">Současný postup na tomhle zařízení se nahradí. Pokud ho chcete zachovat, stáhněte si ho nejdřív do souboru.</p>
        </>,
        confirmLabel: 'Nahrát',
        danger: true
      });
      if (!ok) return;
      importSave(data);
      notify('Postup byl nahrán.', 'success');
      onClose();
    } catch (e) {
      notify(e instanceof SaveImportError ? e.message : 'Postup se nepodařilo nahrát.', 'error');
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await runImport(await file.text());
  };

  const askReset = async () => {
    const ok = await confirm({
      title: 'Smazat veškerý postup?',
      message: 'Hrdinové, výbava, sláva, úspěchy i statistiky zmizí a hra začne úplně od začátku. Tohle nejde vrátit.',
      confirmLabel: 'Smazat postup',
      danger: true
    });
    if (ok) resetGame();
  };

  const install = async () => {
    if (await pwa.promptInstall()) notify('Guild Master se instaluje jako aplikace.', 'success');
  };

  return (
    <Modal
      title="Nastavení"
      icon={<div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-600 flex items-center justify-center text-slate-300"><Settings size={20} /></div>}
      onClose={onClose}
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h3 className={sectionTitleClass}>Ukládání</h3>
          <p className="text-xs text-slate-400">Hra se ukládá sama do prohlížeče, i když ji zavřete. Gilda pak pracuje až 8 hodin bez vás.</p>
          <button onClick={save} className={buttonClass('secondary', 'md', 'self-start')}><Save size={14} /> Uložit teď</button>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className={sectionTitleClass}>Přenos na jiné zařízení</h3>
          <p className="text-xs text-slate-400">Pošlete si postup třeba z počítače do telefonu – kódem, odkazem nebo souborem.</p>
          <div className="grid grid-cols-1 @md:grid-cols-3 gap-2">
            <button onClick={copyCode} disabled={busy} className={buttonClass('secondary', 'sm')}><Copy size={13} /> Kopírovat kód</button>
            <button onClick={shareLink} disabled={busy} className={buttonClass('secondary', 'sm')}><Link2 size={13} /> Sdílet odkaz</button>
            <button onClick={downloadFile} className={buttonClass('secondary', 'sm')}><Download size={13} /> Stáhnout soubor</button>
          </div>
          <textarea
            value={code}
            onChange={e => setCode(e.target.value)}
            rows={3}
            placeholder="Sem vložte kód postupu (začíná GM2.) nebo odkaz s ním…"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-[11px] font-mono text-slate-300 focus:outline-none focus:border-amber-500 resize-y break-all"
            spellCheck={false}
          />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => runImport(code)} disabled={!code.trim()} className={buttonClass('primary', 'sm')}><Upload size={13} /> Nahrát kód</button>
            <button onClick={() => fileInput.current?.click()} className={buttonClass('secondary', 'sm')}><Upload size={13} /> Nahrát soubor</button>
          </div>
          <input ref={fileInput} type="file" accept="application/json,.json,text/plain" className="hidden" onChange={onFile} />
        </section>

        <section className="flex flex-col gap-2">
          <h3 className={sectionTitleClass}>Aplikace</h3>
          {pwa.standalone ? (
            <p className="text-xs text-emerald-300 flex items-center gap-2"><Smartphone size={14} /> Hra běží jako nainstalovaná aplikace a funguje i offline.</p>
          ) : pwa.canInstall ? (
            <>
              <p className="text-xs text-slate-400">Nainstalujte si hru na plochu – spustí se přes celou obrazovku a funguje i bez internetu.</p>
              <button onClick={install} className={buttonClass('primary', 'md', 'self-start')}><Smartphone size={14} /> Nainstalovat aplikaci</button>
            </>
          ) : (
            <p className="text-xs text-slate-400">
              {pwa.ios
                ? 'V Safari klepněte na Sdílet a zvolte „Přidat na plochu“.'
                : 'V Chrome otevřete nabídku ⋮ a zvolte „Přidat na plochu“ nebo „Nainstalovat aplikaci“.'}
            </p>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className={sectionTitleClass}>Hratelnost</h3>
          <label className="flex items-start gap-3 bg-slate-950/40 border border-slate-800 rounded-xl p-3 cursor-pointer">
            <input type="checkbox" checked={gameState.settings.autoPotions} onChange={e => setSetting('autoPotions', e.target.checked)} className="mt-0.5 w-4 h-4 accent-amber-500" />
            <span className="text-xs text-slate-300 leading-relaxed">
              <span className="font-bold text-white flex items-center gap-1"><FlaskConical size={12} /> Automatické léčivé lektvary</span>
              Zraněný hrdina s opakováním si před výpravou vezme lektvar z truhly, místo aby odpočíval.
            </span>
          </label>
        </section>

        <section className={cn('flex flex-col gap-2 border border-rose-900/50 bg-rose-950/10 rounded-xl p-3')}>
          <h3 className={cn(sectionTitleClass, 'text-rose-300')}>Nebezpečná zóna</h3>
          <button onClick={askReset} className={buttonClass('danger', 'sm', 'self-start')}><RotateCcw size={13} /> Smazat postup a začít znovu</button>
        </section>
      </div>
    </Modal>
  );
}
