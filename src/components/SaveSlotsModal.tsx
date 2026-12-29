import { useEffect, useState } from 'react';
import { Clock, Coins, Play, Plus, Trash2, X } from 'lucide-react';
import {
  formatSaveName,
  summarizeSaveSlot,
  type SaveSlotIndex,
  type SaveSlotList,
} from '../world/saveSystem';

interface SaveSlotsModalProps {
  mode: 'new' | 'continue';
  slots: SaveSlotList;
  onClose: () => void;
  onCreateNew: (slotIndex: SaveSlotIndex, rawName: string) => void;
  onContinueSlot: (slotIndex: SaveSlotIndex) => void;
  onDeleteSlot: (slotIndex: SaveSlotIndex) => void;
}

export function SaveSlotsModal({
  mode,
  slots,
  onClose,
  onCreateNew,
  onContinueSlot,
  onDeleteSlot,
}: SaveSlotsModalProps) {
  const firstEmptyIdx = (() => {
    const found = slots.findIndex((s) => s === null);
    return ((found >= 0 ? found : 0) + 1) as SaveSlotIndex;
  })();

  const [selectedSlot, setSelectedSlot] = useState<SaveSlotIndex>(firstEmptyIdx);
  const [rawName, setRawName] = useState('');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  useEffect(() => {
    setConfirmOverwrite(false);
  }, [selectedSlot, mode]);

  const previewName = formatSaveName(rawName || 'DuKhach');
  const existingSelected = slots[selectedSlot - 1];

  const handleConfirmCreate = () => {
    if (existingSelected && !confirmOverwrite) {
      setConfirmOverwrite(true);
      return;
    }
    onCreateNew(selectedSlot, rawName.trim() || 'DuKhach');
  };

  return (
    <div
      data-testid={`save-modal-${mode}`}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/58 p-4"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#eed796]/35 bg-[#122015]/96 p-5 text-[#f4efe1] shadow-[0_28px_70px_rgba(0,0,0,0.58)] sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#eed796]/18 pb-3.5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#eed796]/80">
              Quản lý 5 phiên lưu
            </div>
            <h3 className="font-display text-xl font-bold text-[#fff8e6] sm:text-2xl">
              {mode === 'new' ? 'Chơi mới · Tạo phiên lưu' : 'Chơi tiếp · Chọn phiên lưu'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg border border-white/15 p-1.5 text-[#d9d2bd] transition hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {([1, 2, 3, 4, 5] as const).map((slotIndex) => {
            const record = slots[slotIndex - 1];
            const summary = record ? summarizeSaveSlot(record) : null;
            const isSelected = selectedSlot === slotIndex;

            return (
              <div
                key={slotIndex}
                onClick={() => {
                  if (mode === 'new') setSelectedSlot(slotIndex);
                  else if (record) onContinueSlot(slotIndex);
                }}
                className={`group flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                  mode === 'new'
                    ? isSelected
                      ? 'cursor-pointer border-[#eed796] bg-[#eed796]/14'
                      : 'cursor-pointer border-white/12 bg-white/[0.03] hover:border-[#eed796]/45'
                    : record
                      ? 'cursor-pointer border-[#eed796]/28 bg-white/[0.05] hover:border-[#eed796] hover:bg-[#eed796]/12'
                      : 'border-white/10 bg-black/20 opacity-60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#eed796]/80">
                      Slot {slotIndex}
                    </span>
                    {summary ? (
                      <span className="truncate text-sm font-semibold text-[#fff9e8]">
                        {summary.saveName}
                      </span>
                    ) : (
                      <span className="text-xs italic text-[#b7c0b3]">Trống</span>
                    )}
                  </div>
                  {summary && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-[#d6dfd0]">
                      <span className="inline-flex items-center gap-1 text-[#f3d882]">
                        <Coins className="h-3 w-3" />
                        {summary.moneyText}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#9ec4a3]" />
                        {summary.clockText}
                      </span>
                      <span className="text-[#a9b5a6]">Lưu: {summary.savedAtText}</span>
                    </div>
                  )}
                </div>

                {record && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {mode === 'continue' && (
                      <button
                        type="button"
                        data-testid={`continue-slot-${slotIndex}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onContinueSlot(slotIndex);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#eed796] px-2.5 py-1.5 text-xs font-semibold text-[#132115] transition hover:bg-[#f7e5ad]"
                      >
                        <Play className="h-3 w-3" />
                        <span>Vào</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`delete-slot-${slotIndex}`}
                      aria-label={`Xóa Slot ${slotIndex}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSlot(slotIndex);
                      }}
                      className="rounded-lg border border-red-400/30 bg-red-500/12 p-1.5 text-red-200 transition hover:bg-red-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {mode === 'new' && (
          <div className="mt-4 space-y-3 border-t border-[#eed796]/18 pt-4">
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="new-save-name-input"
                className="text-xs font-medium text-[#e4dec9]"
              >
                Tên phiên lưu (Slot {selectedSlot})
              </label>
              <span className="text-xs text-[#eed796]">
                Hiển thị: <strong className="font-semibold">{previewName}</strong>
              </span>
            </div>
            <input
              id="new-save-name-input"
              data-testid="new-save-name-input"
              type="text"
              value={rawName}
              maxLength={20}
              onChange={(e) => {
                setRawName(e.target.value);
                if (confirmOverwrite) setConfirmOverwrite(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmCreate();
              }}
              placeholder="Ví dụ: Huy → saveHuy"
              className="w-full rounded-lg border border-[#eed796]/35 bg-[#0c160e] px-3.5 py-2 text-sm text-[#fff9e8] placeholder-[#829382] focus:border-[#eed796] focus:outline-none"
            />
            {confirmOverwrite && existingSelected && (
              <div className="rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
                Ô <strong>Slot {selectedSlot}</strong> đang có dữ liệu{' '}
                <strong>{existingSelected.saveName}</strong>. Nhấn lại{' '}
                <strong>Xác nhận ghi đè</strong> để đặt lại 50.000.000đ và bắt đầu mới từ đầu.
              </div>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-[#d8d3c0] hover:bg-white/10"
              >
                Hủy
              </button>
              <button
                type="button"
                data-testid="confirm-new-save-btn"
                onClick={handleConfirmCreate}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  confirmOverwrite
                    ? 'bg-amber-400 text-[#1d1405] hover:bg-amber-300'
                    : 'bg-[#eed796] text-[#132115] hover:bg-[#f6e3a8]'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{confirmOverwrite ? 'Xác nhận ghi đè' : 'Tạo & Bắt đầu'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
