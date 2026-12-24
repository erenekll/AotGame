import { useRef, useState } from 'react';
import { Bone, Download, Eye, EyeOff, Play, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import { NINE_TITANS, type NineTitanId } from '../utils/nineTitansData';
import type { AutoRigMode } from '../utils/autoRigMath';

export interface ImportedRigInfo {
  fileName: string;
  clipNames: string[];
  activeClip: string;
}

export interface AutoRigInfo {
  fileName: string;
  target: 'scout' | 'titan';
  modeUsed: AutoRigMode;
  boneCount: number;
  meshCount: number;
  vertexCount: number;
  clipNames: string[];
  activeClip: string;
  showBones: boolean;
  targetHeightM: number;
  autoRotated: boolean;
}

export interface AutoRigRequest {
  target: 'scout' | 'titan';
  file: File;
  mode: AutoRigMode | 'auto';
  targetHeightM: number;
  armSpread: number;
  legSpacing: number;
  autoUpright: boolean;
  extraRotationDeg: { rx: number; ry: number; rz: number };
}

interface RigModalProps {
  open: boolean;
  activeNineTitan: NineTitanId;
  importedScout: ImportedRigInfo | null;
  importedTitan: ImportedRigInfo | null;
  autoRigInfo: AutoRigInfo | null;
  busyLabel: string | null;
  onClose: () => void;
  onAutoRig: (req: AutoRigRequest) => Promise<void>;
  onExportAutoRigged: () => Promise<void>;
  onToggleAutoRigBones: (show: boolean) => void;
  onExportRig: (target: 'scout' | NineTitanId) => Promise<void>;
  onImportRig: (target: 'scout' | 'titan', file: File) => Promise<void>;
  onSelectClip: (target: 'scout' | 'titan', clipName: string) => void;
  onClearImported: (target: 'scout' | 'titan') => void;
}

export function RigModal({
  open,
  activeNineTitan,
  importedScout,
  importedTitan,
  autoRigInfo,
  busyLabel,
  onClose,
  onAutoRig,
  onExportAutoRigged,
  onToggleAutoRigBones,
  onExportRig,
  onImportRig,
  onSelectClip,
  onClearImported,
}: RigModalProps) {
  const scoutInputRef = useRef<HTMLInputElement | null>(null);
  const titanInputRef = useRef<HTMLInputElement | null>(null);
  const autoRigInputRef = useRef<HTMLInputElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoTarget, setAutoTarget] = useState<'scout' | 'titan'>('titan');
  const [autoMode, setAutoMode] = useState<AutoRigMode | 'auto'>('auto');
  const [autoHeight, setAutoHeight] = useState<number>(15);
  const [armSpread, setArmSpread] = useState<number>(1.0);
  const [legSpacing, setLegSpacing] = useState<number>(1.0);
  const [autoUpright, setAutoUpright] = useState<boolean>(true);
  const [extraRot, setExtraRot] = useState<{ rx: number; ry: number; rz: number }>({
    rx: 0,
    ry: 0,
    rz: 0,
  });
  const [lastAutoFile, setLastAutoFile] = useState<File | null>(null);

  if (!open) return null;

  const handleAutoRigFile = async (
    file?: File,
    override?: Partial<{
      target: 'scout' | 'titan';
      mode: AutoRigMode | 'auto';
      targetHeightM: number;
      armSpread: number;
      legSpacing: number;
      autoUpright: boolean;
      extraRotationDeg: { rx: number; ry: number; rz: number };
    }>
  ) => {
    const f = file ?? lastAutoFile;
    if (!f) return;
    const isNewFile = Boolean(file);
    const nextRot =
      override?.extraRotationDeg ?? (isNewFile ? { rx: 0, ry: 0, rz: 0 } : extraRot);
    if (isNewFile) setExtraRot(nextRot);
    setLastAutoFile(f);
    setErrorMsg(null);
    try {
      await onAutoRig({
        target: override?.target ?? autoTarget,
        file: f,
        mode: override?.mode ?? autoMode,
        targetHeightM: override?.targetHeightM ?? autoHeight,
        armSpread: override?.armSpread ?? armSpread,
        legSpacing: override?.legSpacing ?? legSpacing,
        autoUpright: override?.autoUpright ?? autoUpright,
        extraRotationDeg: nextRot,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Otomatik rig başarısız: ${err.message}`
          : 'Geçerli bir .glb veya .gltf dosyası yükleyin.'
      );
    }
  };

  const bumpExtraRot = (dx: number, dy: number, dz: number) => {
    const next = {
      rx: ((extraRot.rx + dx + 540) % 360) - 180,
      ry: ((extraRot.ry + dy + 540) % 360) - 180,
      rz: ((extraRot.rz + dz + 540) % 360) - 180,
    };
    setExtraRot(next);
    void handleAutoRigFile(undefined, { extraRotationDeg: next });
  };

  const handleFile = async (target: 'scout' | 'titan', file?: File) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      await onImportRig(target, file);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Model yüklenemedi: ${err.message}`
          : 'Geçerli bir .glb veya .gltf dosyası seçin.'
      );
    }
  };

  const activeSpec = NINE_TITANS.find((t) => t.id === activeNineTitan) ?? NINE_TITANS[1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rig ve Animasyon İndir / Yükle"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#0F1419] border border-[#2C3946] text-[#EAF0F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#222E39]">
          <div>
            <h2 className="text-base font-bold text-[#F6FAFD]">
              Rig &amp; Animasyon (.glb İndir / Geri Yükle)
            </h2>
            <p className="text-xs text-[#90A4B8] mt-0.5">
              İsimli kemik hiyerarşisi ve 4 örnek klip (IDLE, RUN, ATTACK_OR_ROAR, DEATH) ile indirip
              Blender/Mixamo/Godot 4.8&apos;de animasyonlayıp geri yükleyebilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md bg-[#1B242E] hover:bg-[#273442] text-[#B8C7D6] cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {errorMsg && (
            <div className="rounded-lg bg-[#3D161A] border border-[#C93B47]/60 px-3.5 py-2.5 text-xs text-[#FFD6DA]">
              {errorMsg}
            </div>
          )}

          {busyLabel && (
            <div className="rounded-lg bg-[#162B26] border border-[#3CA87F]/60 px-3.5 py-2 text-xs text-[#9BEED0]">
              {busyLabel}
            </div>
          )}

          {/* AUTO-RIG SECTION — Upload ANY static .glb, add skeleton + weights + 4 clips, export rigged .glb */}
          <div className="rounded-xl bg-[#131C24] border border-[#3CA87F]/50 p-4 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#7CE5BA]">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Otomatik Rig &amp; Animasyon (.glb Yükle → Rig Ekle → İndir)</span>
                </h3>
                <p className="text-[11px] text-[#9EB2C5] mt-1">
                  Hareketsiz herhangi bir .glb / .gltf modelini seç: tarayıcıda gerçek kemik iskeleti
                  (insansı 19 kemik veya 4 ayaklı 18 kemik), otomatik ağırlık (skinning) ve 4 örnek
                  animasyon (IDLE, RUN, ATTACK_OR_ROAR, DEATH) eklenip hemen dışa aktarılır.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => autoRigInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#3CA87F] hover:bg-[#49BE91] text-[#08120D] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.glb Seç &amp; Rigle</span>
                </button>
                <input
                  ref={autoRigInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  data-testid="autorig-file-input"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleAutoRigFile(f);
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
              <label className="space-y-1">
                <span className="text-[#9CB0C4] block">Hedef Slot</span>
                <select
                  value={autoTarget}
                  onChange={(e) => {
                    const v = e.target.value as 'scout' | 'titan';
                    setAutoTarget(v);
                    setAutoHeight(v === 'scout' ? 1.75 : 15);
                  }}
                  className="w-full rounded-md bg-[#0E141A] border border-[#2B3A48] px-2.5 py-1.5 text-[#EAF1F6]"
                >
                  <option value="titan">Titan Slotu (15 m)</option>
                  <option value="scout">Eren / İzci Slotu (1.75 m)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[#9CB0C4] block">İskelet Tipi</span>
                <select
                  value={autoMode}
                  onChange={(e) => setAutoMode(e.target.value as AutoRigMode | 'auto')}
                  className="w-full rounded-md bg-[#0E141A] border border-[#2B3A48] px-2.5 py-1.5 text-[#EAF1F6]"
                >
                  <option value="auto">Otomatik Algıla</option>
                  <option value="humanoid">İnsansı (19 Kemik)</option>
                  <option value="quadruped">4 Ayaklı (18 Kemik)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[#9CB0C4] flex justify-between">
                  <span>Boy (m)</span>
                  <span className="font-mono text-[#DCE8F2]">{autoHeight.toFixed(2)} m</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={30}
                  step={0.25}
                  value={autoHeight}
                  onChange={(e) => setAutoHeight(Number(e.target.value))}
                  className="w-full accent-[#3CA87F]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[#9CB0C4] flex justify-between">
                    <span>Kol</span>
                    <span className="font-mono">{armSpread.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.4}
                    step={0.05}
                    value={armSpread}
                    onChange={(e) => setArmSpread(Number(e.target.value))}
                    className="w-full accent-[#3CA87F]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#9CB0C4] flex justify-between">
                    <span>Bacak</span>
                    <span className="font-mono">{legSpacing.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.45}
                    step={0.05}
                    value={legSpacing}
                    onChange={(e) => setLegSpacing(Number(e.target.value))}
                    className="w-full accent-[#3CA87F]"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <label className="inline-flex items-center gap-2 text-[#B8CCDF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoUpright}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoUpright(checked);
                    if (lastAutoFile) void handleAutoRigFile(undefined, { autoUpright: checked });
                  }}
                  className="accent-[#3CA87F]"
                />
                <span>Yatay / Z-Up modelleri otomatik dikleştir</span>
              </label>
              <span className="text-[10px] text-[#7D95AB]">
                Eğer model ters veya yan duruyorsa aşağıdan tek tıkla döndür
              </span>
            </div>

            {autoRigInfo && (
              <div className="rounded-lg bg-[#0D1318] border border-[#2C3F4D] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#F2F7FB] truncate flex items-center gap-1.5">
                      <Bone className="w-3.5 h-3.5 text-[#7CE5BA] shrink-0" aria-hidden="true" />
                      <span>{autoRigInfo.fileName}</span>
                    </p>
                    <p className="text-[11px] text-[#98ADC2] mt-0.5 font-mono">
                      {autoRigInfo.modeUsed === 'quadruped' ? '4 Ayaklı' : 'İnsansı'} ·{' '}
                      {autoRigInfo.boneCount} kemik · {autoRigInfo.meshCount} mesh ·{' '}
                      {autoRigInfo.vertexCount.toLocaleString('tr-TR')} vertex ·{' '}
                      {autoRigInfo.targetHeightM.toFixed(2)} m
                      {autoRigInfo.autoRotated ? ' · dikleştirildi' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {lastAutoFile && (
                      <button
                        type="button"
                        disabled={Boolean(busyLabel)}
                        onClick={() => void handleAutoRigFile()}
                        className="px-2.5 py-1.5 rounded-md bg-[#1D2A36] hover:bg-[#273847] text-[11px] font-medium text-[#D6E4F0] cursor-pointer"
                      >
                        Yeniden Rigle
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleAutoRigBones(!autoRigInfo.showBones)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#1D2A36] hover:bg-[#273847] text-[11px] font-medium text-[#D6E4F0] cursor-pointer"
                    >
                      {autoRigInfo.showBones ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{autoRigInfo.showBones ? 'Kemikleri Gizle' : 'Kemikleri Göster'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void onExportAutoRigged()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F0C878] hover:bg-[#F7D793] text-[#171206] text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Rig&apos;li .glb İndir</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1F2D3A]">
                  <span className="text-[10px] text-[#8DA2B6] mr-1">Yön:</span>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => bumpExtraRot(90, 0, 0)}
                    className="px-2 py-1 rounded text-[10px] font-mono bg-[#1A2530] hover:bg-[#253545] text-[#C8D6E3] cursor-pointer disabled:opacity-50"
                  >
                    X+90°
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => bumpExtraRot(-90, 0, 0)}
                    className="px-2 py-1 rounded text-[10px] font-mono bg-[#1A2530] hover:bg-[#253545] text-[#C8D6E3] cursor-pointer disabled:opacity-50"
                  >
                    X-90°
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => bumpExtraRot(0, 0, 90)}
                    className="px-2 py-1 rounded text-[10px] font-mono bg-[#1A2530] hover:bg-[#253545] text-[#C8D6E3] cursor-pointer disabled:opacity-50"
                  >
                    Z+90°
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => bumpExtraRot(0, 0, -90)}
                    className="px-2 py-1 rounded text-[10px] font-mono bg-[#1A2530] hover:bg-[#253545] text-[#C8D6E3] cursor-pointer disabled:opacity-50"
                  >
                    Z-90°
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => bumpExtraRot(0, 90, 0)}
                    className="px-2 py-1 rounded text-[10px] font-mono bg-[#1A2530] hover:bg-[#253545] text-[#C8D6E3] cursor-pointer disabled:opacity-50"
                  >
                    Y+90°
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => bumpExtraRot(0, 0, 180)}
                    className="px-2 py-1 rounded text-[10px] font-mono bg-[#1A2530] hover:bg-[#253545] text-[#C8D6E3] cursor-pointer disabled:opacity-50"
                  >
                    Baş-Ayak 180°
                  </button>
                  {(extraRot.rx !== 0 || extraRot.ry !== 0 || extraRot.rz !== 0) && (
                    <button
                      type="button"
                      disabled={Boolean(busyLabel)}
                      onClick={() => {
                        const zero = { rx: 0, ry: 0, rz: 0 };
                        setExtraRot(zero);
                        void handleAutoRigFile(undefined, { extraRotationDeg: zero });
                      }}
                      className="px-2 py-1 rounded text-[10px] font-mono bg-[#2D2324] hover:bg-[#3F2F31] text-[#F4C2C6] cursor-pointer disabled:opacity-50"
                    >
                      Yön Sıfırla
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-[#8DA2B6] mr-1">Önizle:</span>
                  {autoRigInfo.clipNames.map((cn) => (
                    <button
                      key={cn}
                      type="button"
                      onClick={() => onSelectClip(autoRigInfo.target, cn)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono cursor-pointer ${
                        autoRigInfo.activeClip === cn
                          ? 'bg-[#3CA87F] text-[#08120D] font-bold'
                          : 'bg-[#1D2732] text-[#C8D6E3] hover:bg-[#283645]'
                      }`}
                    >
                      <Play className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>{cn}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onClearImported(autoRigInfo.target)}
                    className="ml-auto inline-flex items-center gap-1 text-[10px] text-[#F0A8AD] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Varsayılana dön</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Export section */}
          <div className="border-t border-[#222E39] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7CE5BA] mb-2.5">
              1. Hazır Karakter / Titan Rig İndir (.glb)
            </h3>

            <button
              type="button"
              disabled={Boolean(busyLabel)}
              onClick={() => onExportRig('scout')}
              className="w-full mb-3 flex items-center justify-between gap-3 rounded-lg bg-[#17212B] hover:bg-[#1F2C39] border border-[#2C3B49] px-4 py-3 text-left cursor-pointer disabled:opacity-50"
            >
              <div>
                <p className="text-sm font-semibold text-[#F4F8FB]">Eren Yeager (Keşif Birliği · 1.75 m)</p>
                <p className="text-[11px] text-[#8EA2B6]">
                  Çift bıçak, ODM kemeri, pelerin ve isimli eklem ağacı + 4 örnek animasyon
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#3CA87F] text-[#08120D] text-xs font-bold shrink-0">
                <Download className="w-3.5 h-3.5" />
                <span>.glb İndir</span>
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {NINE_TITANS.map((t) => {
                const isActive = t.id === activeNineTitan;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => onExportRig(t.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left border cursor-pointer transition-colors disabled:opacity-50 ${
                      isActive
                        ? 'bg-[#1A2930] border-[#4CC093]/70 hover:bg-[#22353E]'
                        : 'bg-[#151C23] border-[#26323E] hover:bg-[#1E2833]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#EFF5FA] truncate">{t.nameTr}</p>
                      <p className="text-[10px] text-[#899EB2] truncate">
                        {t.canonicalHeightM} m · Rig + 4 klip
                      </p>
                    </div>
                    <Download className="w-3.5 h-3.5 text-[#7CE5BA] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Import section */}
          <div className="border-t border-[#222E39] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F0C878] mb-2.5">
              2. Animasyonlu .glb / .gltf Geri Yükle
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Scout import */}
              <div className="rounded-lg bg-[#151C23] border border-[#26323E] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#F4F8FB]">Eren Yeager</p>
                    <p className="text-[10px] text-[#8EA2B6]">
                      {importedScout ? importedScout.fileName : 'Varsayılan prosedürel rig aktif'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => scoutInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#22313F] hover:bg-[#2C3F52] text-[11px] font-medium text-[#E4EDF6] cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Yükle</span>
                  </button>
                  <input
                    ref={scoutInputRef}
                    type="file"
                    accept=".glb,.gltf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleFile('scout', f);
                    }}
                  />
                </div>

                {importedScout && (
                  <div className="space-y-2 pt-1 border-t border-[#222E39]">
                    <div className="flex flex-wrap gap-1.5">
                      {importedScout.clipNames.length > 0 ? (
                        importedScout.clipNames.map((cn) => (
                          <button
                            key={cn}
                            type="button"
                            onClick={() => onSelectClip('scout', cn)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono cursor-pointer ${
                              importedScout.activeClip === cn
                                ? 'bg-[#3CA87F] text-[#08120D] font-bold'
                                : 'bg-[#1F2A35] text-[#C8D6E3] hover:bg-[#293745]'
                            }`}
                          >
                            <Play className="w-2.5 h-2.5" />
                            <span>{cn}</span>
                          </button>
                        ))
                      ) : (
                        <span className="text-[10px] text-[#8EA2B6]">Klip bulunamadı (statik mesh)</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onClearImported('scout')}
                      className="inline-flex items-center gap-1 text-[10px] text-[#F0A8AD] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Varsayılan rig&apos;e dön</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Active Titan import */}
              <div className="rounded-lg bg-[#151C23] border border-[#26323E] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#F4F8FB]">
                      Aktif Titan ({activeSpec.nameTr})
                    </p>
                    <p className="text-[10px] text-[#8EA2B6]">
                      {importedTitan ? importedTitan.fileName : 'Varsayılan 9 Titan rig aktif'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => titanInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#22313F] hover:bg-[#2C3F52] text-[11px] font-medium text-[#E4EDF6] cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Yükle</span>
                  </button>
                  <input
                    ref={titanInputRef}
                    type="file"
                    accept=".glb,.gltf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleFile('titan', f);
                    }}
                  />
                </div>

                {importedTitan && (
                  <div className="space-y-2 pt-1 border-t border-[#222E39]">
                    <div className="flex flex-wrap gap-1.5">
                      {importedTitan.clipNames.length > 0 ? (
                        importedTitan.clipNames.map((cn) => (
                          <button
                            key={cn}
                            type="button"
                            onClick={() => onSelectClip('titan', cn)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono cursor-pointer ${
                              importedTitan.activeClip === cn
                                ? 'bg-[#3CA87F] text-[#08120D] font-bold'
                                : 'bg-[#1F2A35] text-[#C8D6E3] hover:bg-[#293745]'
                            }`}
                          >
                            <Play className="w-2.5 h-2.5" />
                            <span>{cn}</span>
                          </button>
                        ))
                      ) : (
                        <span className="text-[10px] text-[#8EA2B6]">Klip bulunamadı (statik mesh)</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onClearImported('titan')}
                      className="inline-flex items-center gap-1 text-[10px] text-[#F0A8AD] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Varsayılan Titan&apos;a dön</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
