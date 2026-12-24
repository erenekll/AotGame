import { useEffect, useState } from 'react';
import { Flame, Shield, Swords, Users, X, Zap } from 'lucide-react';
import {
  NINE_TITANS,
  getNineTitanSkillBurstRadius,
  type NineTitanId,
  type NineTitanSpec,
} from '../utils/nineTitansData';

interface TitanSelectModalProps {
  open: boolean;
  activeTitanId: NineTitanId;
  onClose: () => void;
  onSelectTitan: (id: NineTitanId) => void;
}

const FOUNDING_ART_URL = '/assets/aistudio/image_78efd91c.png';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function TitanEmblem({ id, color }: { id: NineTitanId; color: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-10 h-10 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" stroke={color} strokeOpacity="0.32" strokeWidth="1.5" />
      {id === 'founding' && (
        <g stroke={color} strokeWidth="2.2" strokeLinecap="round">
          <path d="M32 10v44M20 18c-8 8-8 22 0 30M44 18c8 8 8 22 0 30" />
          <path d="M13 28c6-4 12-4 19 0 7-4 13-4 19 0" strokeOpacity="0.8" />
          <circle cx="32" cy="24" r="3.5" fill={color} />
        </g>
      )}
      {id === 'colossal' && (
        <g stroke={color} strokeWidth="2.2" strokeLinecap="round">
          <path d="M20 50V26c0-8 5-14 12-14s12 6 12 14v24" />
          <path d="M22 30h20M22 38h20M24 46h16" strokeOpacity="0.7" />
        </g>
      )}
      {id === 'armored' && (
        <g stroke={color} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M32 11l18 7v15c0 11-7 17-18 21-11-4-18-10-18-21V18l18-7z" />
          <path d="M32 17v31M20 26h24" strokeOpacity="0.65" />
        </g>
      )}
      {id === 'attack' && (
        <g stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 46L44 16M30 16h14v14" />
          <path d="M18 32l12 12" strokeOpacity="0.7" />
        </g>
      )}
      {id === 'female' && (
        <g stroke={color} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M32 11l11 21-11 21-11-21 11-21z" />
          <path d="M21 32h22" strokeOpacity="0.7" />
        </g>
      )}
      {id === 'beast' && (
        <g stroke={color} strokeWidth="2.2" strokeLinecap="round">
          <circle cx="32" cy="34" r="14" strokeDasharray="4 4" />
          <path d="M20 22l4 10M32 16v12M44 22l-4 10" />
        </g>
      )}
      {id === 'jaw' && (
        <g stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 24l16 24 16-24" />
          <path d="M20 24l6 8 6-8 6 8 6-8" />
        </g>
      )}
      {id === 'cart' && (
        <g stroke={color} strokeWidth="2.2" strokeLinecap="round">
          <rect x="16" y="28" width="32" height="14" rx="3" />
          <path d="M24 28v-8h22v4" />
          <circle cx="22" cy="46" r="3" />
          <circle cx="42" cy="46" r="3" />
        </g>
      )}
      {id === 'warhammer' && (
        <g stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 14v38" />
          <rect x="18" y="12" width="28" height="12" rx="2" />
          <path d="M24 52h16" />
        </g>
      )}
    </svg>
  );
}

function getStatNormalized(spec: NineTitanSpec): { heightPct: number; speedPct: number; powerPct: number; radiusM: number } {
  const radiusM = getNineTitanSkillBurstRadius(spec.id);
  return {
    heightPct: Math.min(100, Math.round((Math.log10(spec.canonicalHeightM + 1) / Math.log10(351)) * 100)),
    speedPct: Math.min(100, Math.round((spec.moveSpeed / 5.6) * 100)),
    powerPct: Math.min(100, Math.round((radiusM / 30) * 100)),
    radiusM,
  };
}

export function TitanSelectModal({
  open,
  activeTitanId,
  onClose,
  onSelectTitan,
}: TitanSelectModalProps) {
  const [focusedId, setFocusedId] = useState<NineTitanId>(activeTitanId);
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    if (open) {
      setFocusedId(activeTitanId);
    }
  }, [open, activeTitanId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const focused = NINE_TITANS.find((t) => t.id === focusedId) ?? NINE_TITANS[0];
  const accent = hexToCss(focused.accentColorHex);
  const stats = getStatNormalized(focused);
  const isFounding = focused.id === 'founding';

  const handleSummon = () => {
    onSelectTitan(focused.id);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dev Seçimi Ekranı"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070A0E]/90 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#10151C] border border-[#2A3542] text-[#EDF2F7] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#212B36]">
          <div>
            <p className="text-xs text-[#4CC093] font-medium">
              Dokuz Ana Titan · Seçim ve Güç Ekranı
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#F7FAFC]">
              Dev Seçimi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dev seçimini kapat"
            className="p-2 rounded-lg bg-[#1A222C] hover:bg-[#25313E] text-[#BCCBD9] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-column showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 items-stretch">
          {/* Left: 3x3 Titan roster grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3 content-start">
            {NINE_TITANS.map((titan) => {
              const selected = titan.id === focusedId;
              const isActiveInArena = titan.id === activeTitanId;
              const tAccent = hexToCss(titan.accentColorHex);
              return (
                <button
                  key={titan.id}
                  type="button"
                  onClick={() => setFocusedId(titan.id)}
                  onDoubleClick={() => {
                    onSelectTitan(titan.id);
                    onClose();
                  }}
                  aria-pressed={selected}
                  className={`group flex flex-col justify-between text-left rounded-xl p-3.5 border transition-all duration-150 cursor-pointer min-h-[118px] ${
                    selected
                      ? 'bg-[#18222C] border-[#4CC093] ring-1 ring-[#4CC093]/40'
                      : 'bg-[#141B23] border-[#242F3B] hover:bg-[#19222C] hover:border-[#364657]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <TitanEmblem id={titan.id} color={selected ? tAccent : '#92A5B8'} />
                    <span className="font-mono text-[11px] tabular-nums text-[#8FA3B8]">
                      {titan.canonicalHeightM}m
                    </span>
                  </div>

                  <div className="mt-3">
                    <p className="text-sm font-semibold text-[#F4F7FA] leading-tight">
                      {titan.nameTr}
                    </p>
                    <p className="mt-1 text-[11px] text-[#8EA2B6] leading-snug">
                      {isActiveInArena ? 'Arenada aktif' : titan.titleTr.split('·')[0].trim()}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Focused Titan hero preview */}
          <div className="lg:col-span-5 flex flex-col rounded-xl bg-[#141B23] border border-[#242F3B] overflow-hidden">
            {/* Art / Silhouette Hero Header */}
            <div className="relative h-52 sm:h-56 bg-[#0B1016] overflow-hidden">
              {isFounding && !artFailed ? (
                <>
                  <img
                    src={FOUNDING_ART_URL}
                    alt="Kurucu Titan devasa iskelet formu ve Koordinat ağacı"
                    referrerPolicy="no-referrer"
                    onError={() => setArtFailed(true)}
                    className="w-full h-full object-cover object-[50%_14%]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141B23] via-[#141B23]/30 to-transparent" />
                </>
              ) : (
                <div
                  className="w-full h-full flex flex-col items-center justify-center relative"
                  style={{
                    background: `radial-gradient(circle at 50% 42%, ${accent}26 0%, #0D131A 68%)`,
                  }}
                >
                  <div className="scale-[2.2] opacity-95">
                    <TitanEmblem id={focused.id} color={accent} />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141B23] via-transparent to-transparent" />
                </div>
              )}

              <div className="absolute bottom-3.5 left-5 right-5 flex items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] text-[#A9BCCF] font-medium">
                    {focused.canonicalHeightM} m · {focused.quadruped ? 'Dört Ayaklı' : isFounding ? 'Devasa İskelet' : 'İki Ayaklı'}
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC] leading-tight">
                    {focused.nameTr}
                  </h3>
                </div>
                <span
                  className="w-3 h-3 rounded-full shrink-0 mb-1.5"
                  style={{ backgroundColor: accent }}
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Stats & Skill breakdown */}
            <div className="p-5 flex flex-col flex-1 justify-between gap-4">
              <div className="space-y-4">
                <p className="text-xs text-[#A3B5C7] leading-relaxed">
                  {focused.titleTr}. {focused.skillDescTr}.
                </p>

                {/* Quantitative bars from actual NineTitanSpec */}
                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] text-[#96A9BC] mb-1">
                      <span>Boy (Anime Ölçeği)</span>
                      <span className="font-mono tabular-nums text-[#E6EEF5]">{focused.canonicalHeightM} m</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#222E3A] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{ width: `${stats.heightPct}%`, backgroundColor: accent }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-[#96A9BC] mb-1">
                      <span>Hareket Hızı</span>
                      <span className="font-mono tabular-nums text-[#E6EEF5]">{focused.moveSpeed.toFixed(1)} m/s</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#222E3A] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200 bg-[#4CC093]"
                        style={{ width: `${stats.speedPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-[#96A9BC] mb-1">
                      <span>Yetenek Etki Alanı</span>
                      <span className="font-mono tabular-nums text-[#E6EEF5]">{stats.radiusM} m</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#222E3A] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200 bg-[#E0A44D]"
                        style={{ width: `${stats.powerPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Special Founding Titan Wall Titan command preview */}
                {isFounding && (
                  <div className="rounded-lg bg-[#0F1820] border border-[#2C4652] px-3.5 py-2.5 text-[11px] text-[#C5E9F2] space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#8EF5FF]">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>10 Sur Devi Komut Sistemi</span>
                    </div>
                    <p className="text-[#9AB9C4]">
                      Arenaya indiğinde 10 Sur Devi çağırır: Saldır (1) · Dur (2) · İleri (3) · Sıralan (4).
                    </p>
                  </div>
                )}

                {/* Signature combat summary */}
                <div className="pt-2 border-t border-[#222C36] flex items-center justify-between text-[11px] text-[#9FB2C5]">
                  <span className="inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#E8AE5A]" aria-hidden="true" />
                    <span>{focused.skillNameTr}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#7CE5BA]">
                    <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>3 Vuruş Kombo</span>
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSummon}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#3CA87F] hover:bg-[#4CC093] text-[#09130E] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-4 h-4" aria-hidden="true" />
                  <span>Arenaya Çağır</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-3 rounded-xl bg-[#1B242E] hover:bg-[#26323F] text-[#C8D6E3] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Shield className="w-4 h-4 inline-block mr-1.5 -mt-0.5" aria-hidden="true" />
                  <span>Vazgeç</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
