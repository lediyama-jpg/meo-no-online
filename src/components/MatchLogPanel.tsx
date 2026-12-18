import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ScrollText, X } from 'lucide-react';
import { LogEntry } from '../engine';

interface MatchLogPanelProps {
  logs: LogEntry[];
  turnsPlayed: number;
}

function renderHighlightedLog(message: string) {
  const tokenRegex =
    /(TẤN CÔNG|TỰ TẤN CÔNG|Tấn Công|Tự Tấn Công|ĐÃ NỔ|ĐÃ BỊ LOẠI|BÙM!|MÈO NỔ|Mèo Nổ|GỠ BOM|Gỡ Bom|CHIẾN THẮNG|NOPE!|NOPE|YUP!)/g;
  const parts = message.split(tokenRegex);

  return parts.map((part, idx) => {
    if (
      part === 'TẤN CÔNG' ||
      part === 'TỰ TẤN CÔNG' ||
      part === 'Tấn Công' ||
      part === 'Tự Tấn Công'
    ) {
      return (
        <span key={idx} className="font-bold text-[#FFB732]">
          {part}
        </span>
      );
    }
    if (
      part === 'ĐÃ NỔ' ||
      part === 'ĐÃ BỊ LOẠI' ||
      part === 'BÙM!' ||
      part === 'MÈO NỔ' ||
      part === 'Mèo Nổ'
    ) {
      return (
        <span key={idx} className="font-bold text-[#E63946]">
          {part}
        </span>
      );
    }
    if (part === 'GỠ BOM' || part === 'Gỡ Bom' || part === 'CHIẾN THẮNG') {
      return (
        <span key={idx} className="font-bold text-[#38B000]">
          {part}
        </span>
      );
    }
    if (part === 'NOPE!' || part === 'NOPE' || part === 'YUP!') {
      return (
        <span key={idx} className="font-bold text-[#FF70A6]">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MatchLogPanel: React.FC<MatchLogPanelProps> = ({
  logs,
  turnsPlayed,
}) => {
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const desktopListRef = useRef<HTMLDivElement | null>(null);
  const mobileListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (desktopListRef.current) {
      desktopListRef.current.scrollTop = desktopListRef.current.scrollHeight;
    }
    if (mobileExpanded && mobileListRef.current) {
      mobileListRef.current.scrollTop = mobileListRef.current.scrollHeight;
    }
  }, [logs.length, mobileExpanded]);

  const latest = logs[logs.length - 1];

  return (
    <>
      {/* Desktop Top-Right Collapsible Panel */}
      <div className="hidden lg:block shrink-0">
        {desktopCollapsed ? (
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            className="comic-panel px-3 py-2 flex items-center gap-2 text-xs font-bold text-[#FFB732] hover:border-[#FFB732]/60 cursor-pointer shadow-lg"
          >
            <ScrollText className="w-4 h-4" />
            Nhật ký ({logs.length})
          </button>
        ) : (
          <div className="w-72 xl:w-80 comic-panel p-3 shadow-2xl flex flex-col max-h-60">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#FFB732]/20">
              <div className="flex items-center gap-1.5">
                <ScrollText className="w-4 h-4 text-[#FFB732]" />
                <span className="font-display font-bold uppercase tracking-wide text-sm text-[#FFB732]">
                  Nhật ký trận đấu
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold text-[#D4B2A7]">
                  Lượt #{turnsPlayed + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setDesktopCollapsed(true)}
                  className="p-0.5 rounded text-[#D4B2A7] hover:text-[#FFF8F0] hover:bg-[#4B1E1E] cursor-pointer"
                  title="Thu gọn nhật ký"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              ref={desktopListRef}
              className="flex-1 overflow-y-auto thin-scroll space-y-1.5 pr-1 text-xs"
            >
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="leading-snug text-[#FFF8F0]/90 bg-[#1C0A0A]/45 rounded-lg px-2 py-1 border border-[#5C2A2A]/40"
                >
                  {renderHighlightedLog(log.message)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Compact 1-Line Strip + Expandable Drawer */}
      <div className="lg:hidden px-2 pb-1 shrink-0 w-full max-w-xl mx-auto">
        <div className="comic-panel px-3 py-1.5">
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ScrollText className="w-3.5 h-3.5 text-[#FFB732] shrink-0" />
              <span className="text-xs text-[#FFF8F0] truncate">
                {latest
                  ? renderHighlightedLog(latest.message)
                  : 'Trận đấu đã bắt đầu!'}
              </span>
            </div>
            <span className="text-[#D4B2A7] shrink-0">
              {mobileExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {mobileExpanded && (
            <div
              ref={mobileListRef}
              className="mt-2 pt-2 border-t border-[#FFB732]/20 max-h-28 overflow-y-auto thin-scroll space-y-1 text-[11px]"
            >
              {logs.map((log) => (
                <div key={log.id} className="text-[#FFF8F0]/90 leading-snug">
                  {renderHighlightedLog(log.message)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
