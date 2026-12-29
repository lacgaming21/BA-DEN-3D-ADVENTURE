import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import type { ChatMessage } from '../multiplayer/protocol';

interface QuickChatBoxProps {
  messages: readonly ChatMessage[];
  lastActivityAt: number;
  isOpen: boolean;
  mobileControls: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onOpenChange: (open: boolean) => void;
  onSendChat: (text: string) => void;
  onReturnFocus?: () => void;
}

export function QuickChatBox({
  messages,
  lastActivityAt,
  isOpen,
  mobileControls,
  inputRef,
  onOpenChange,
  onSendChat,
  onReturnFocus,
}: QuickChatBoxProps) {
  const [draft, setDraft] = useState('');
  const [faded, setFaded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFaded(false);
      return;
    }
    const checkFade = () => {
      setFaded(Date.now() - lastActivityAt > 5500);
    };
    checkFade();
    const timer = window.setInterval(checkFade, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, lastActivityAt]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const closeAndReturnFocus = () => {
    onOpenChange(false);
    inputRef.current?.blur();
    onReturnFocus?.();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (trimmed) {
      onSendChat(trimmed);
      setDraft('');
    }
    closeAndReturnFocus();
  };

  const visibleMessages = messages.slice(-8);
  const isMutedOpacity = faded && !isOpen && !hovered;

  return (
    <section
      aria-label="Khung chat nhanh"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`pointer-events-auto fixed left-3 sm:left-4 z-20 w-[calc(100vw-24px)] max-w-[308px] rounded-xl border border-[#f5eedc]/18 bg-[#162217]/86 text-[#f6f2e8] shadow-lg transition-opacity duration-300 ${
        mobileControls ? 'bottom-44' : 'bottom-4'
      } ${isMutedOpacity ? 'opacity-40' : 'opacity-100'}`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6decb]">
          <MessageSquare className="h-3.5 w-3.5 text-[#eed796]" />
          <span>Chat nhanh</span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            const next = !isOpen;
            onOpenChange(next);
            if (next) {
              requestAnimationFrame(() => inputRef.current?.focus());
            } else {
              onReturnFocus?.();
            }
          }}
          className="font-mono-key rounded border border-white/15 bg-white/8 px-1.5 py-0.5 text-[10px] text-[#dcd4c2] hover:bg-white/15"
        >
          Enter / T
        </button>
      </div>

      <div
        ref={listRef}
        data-testid="chat-messages"
        className="max-h-32 overflow-y-auto px-3 py-2 space-y-1 text-xs leading-snug"
      >
        {visibleMessages.length === 0 ? (
          <div className="text-[11px] text-[#a7b3a2]">
            Nhấn Enter hoặc T để trò chuyện cùng mọi người trong phòng...
          </div>
        ) : (
          visibleMessages.map((msg) =>
            msg.kind === 'system' ? (
              <div key={msg.id} className="text-[11px] italic text-[#9adcf0]">
                • {msg.text}
              </div>
            ) : (
              <div key={msg.id} className="break-words">
                <span
                  style={{ color: msg.senderColor || '#eed796' }}
                  className="font-semibold"
                >
                  {msg.senderName}:
                </span>{' '}
                <span className="text-[#f4efe2]">{msg.text}</span>
              </div>
            ),
          )
        )}
      </div>

      {isOpen && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex items-center gap-1.5 border-t border-white/10 px-2.5 py-2"
        >
          <input
            ref={inputRef}
            data-testid="chat-input"
            type="text"
            maxLength={160}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => onOpenChange(true)}
            onBlur={(e) => {
              const nextTarget = e.relatedTarget;
              if (nextTarget instanceof Node && formRef.current?.contains(nextTarget)) {
                return;
              }
              onOpenChange(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                closeAndReturnFocus();
              }
            }}
            placeholder="Nhập tin nhắn... (Enter gửi, Esc đóng)"
            className="min-w-0 flex-1 rounded-lg border border-white/18 bg-[#0f1810] px-2.5 py-1.5 text-xs text-[#fbf7ec] placeholder-[#8f9b8c] focus:border-[#eed796] focus:outline-none"
          />
          <button
            type="submit"
            tabIndex={-1}
            aria-label="Gửi tin nhắn"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eed796] text-[#182419] hover:bg-[#f7e5b2] transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </section>
  );
}
