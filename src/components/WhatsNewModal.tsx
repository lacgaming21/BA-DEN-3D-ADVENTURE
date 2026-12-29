import { Sparkles, X } from 'lucide-react';

interface WhatsNewModalProps {
  open: boolean;
  onClose: () => void;
}

interface UpdateRelease {
  version: string;
  dateLabel: string;
  badge: string;
  items: readonly string[];
}

const RELEASES: readonly UpdateRelease[] = [
  {
    version: 'v3.0 · Trailer Võng/Lửa Trại, Túi Đồ 200 Món & Tối Ưu Mali-T830',
    dateLabel: 'Mới nhất',
    badge: 'bg-[#eed796] text-[#182419]',
    items: [
      'Trailer ngủ võng hoạt họa khi nghỉ trưa tại Cafe Võng Hồ Thủy Dương: nhịp võng đung đưa êm ái, nắng trưa ngả vàng sang 14:30 chiều.',
      'Trailer tụ họp lửa trại qua đêm tùy biến theo số người thực tế trong phòng (1 mình yên bình, nhóm nhỏ ấm cúng hoặc tụ họp đông vui tới 8 người).',
      'Túi đồ hành trang chứa tối đa 200 món (phím tắt [B]/[I] hoặc nút Túi đồ trên HUD), tự động lưu theo từng ô save{tên}. Mua đồ ăn & nước uống sẽ bỏ vào túi, khi ăn/uống có hiệu ứng hình ảnh và âm thanh riêng.',
      'Tối ưu hóa cực mạnh cho dòng GPU yếu Mali-T830 trở xuống (tắt mờ hậu kỳ/backdrop-blur, giảm DPR & tầm nhìn hợp lý, giới hạn nhiệt độ 30 FPS ổn định, ẩn cỏ trang trí nặng).',
      'Di dời Khu Cắm Trại ra bãi cỏ trống thoáng và Quán Nước Giải Khát Chùa Bà khỏi khu cầu thang.',
    ],
  },
  {
    version: 'v2.9 · Cốt Truyện Xe Buýt, Phòng Soát Vé & Phân Quyền Owner',
    dateLabel: 'Đã ra mắt',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Cốt truyện Trailer mở đầu hoạt họa: từng du khách xếp hàng bước lên xe buýt Núi Bà Đen Express, xe chạy tới cổng khu du lịch rồi dừng tại phòng soát vé.',
      'Đưa vé tương tác ngay tại Phòng Soát Vé (bấm "Đưa vé qua cửa" hoặc phím E / Enter / Space) để đóng dấu HỢP LỆ, mở thanh chắn và bước vào thế giới 3D.',
      'Thêm cấp quyền Owner cao hơn Admin: thành viên thường gửi yêu cầu xin làm Admin và chờ Owner duyệt, từ chối hoặc thu hồi trực tiếp trong tab Duyệt Admin.',
    ],
  },
  {
    version: 'v2.8 · 5 Phiên Lưu, Sinh Tồn, Minimap & Dịch Vụ Tây Ninh',
    dateLabel: 'Đã ra mắt',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Hệ thống 5 ô lưu độc lập dạng save{tên} với nút Chơi mới, Chơi tiếp, tự động lưu và nút Lưu game trong menu ESC.',
      'Thanh sinh tồn Máu / Đói / Khát, tiền khởi đầu 50.000.000đ, chu kỳ Ngày/Đêm và Bản đồ thu nhỏ (Minimap) ở giữa phía dưới.',
      'Bố trí Quán Ăn đặc sản Tây Ninh, Quán Nước giải khát, Cafe Võng nghỉ trưa và Bãi Cắm Trại (tương tác bằng phím E hoặc click).',
      'Cải thiện ánh sáng đổ bóng mềm, cây đung đưa theo gió, hiệu ứng lá rơi xoay và nút chuyển nhanh Đồ họa Cao / Nhẹ.',
    ],
  },
  {
    version: 'v2.7 · Tối Ưu Điện Thoại Cũ & Chế Độ 2D Không Cần WebGL',
    dateLabel: 'Đã ra mắt',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Thêm chế độ "2D · Ko WebGL" bằng Canvas 2D: máy/điện thoại không hỗ trợ WebGL hoặc bị lỗi đồ họa vẫn vào chơi chung phòng mượt mà (Núi Bà Đen & Phòng Máy Admin).',
      'Thêm cấu hình "ĐT cũ · Siêu nhẹ" (render 0.4×–0.5×, texture 128px siêu tốc, bầu trời nhẹ, tắt hậu kỳ & normal map) để thoát hẳn cảnh 1 FPS.',
      'Tự động phát hiện điện thoại Android/iOS đời cũ, Win 7, RAM thấp, GPU yếu và tự hạ đồ họa khi máy tụt dưới 20 FPS.',
    ],
  },
  {
    version: 'v2.6 · Âm Thanh Gió Núi, Thông Báo 4s & Cảnh Báo Riêng',
    dateLabel: 'Đã ra mắt',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Thêm mục Âm Thanh & Gió Núi trong Cài đặt: bật/tắt gió, chỉnh âm lượng gió, đổi kiểu gió (Gió nhẹ, Gió núi, Gió lớn), bật/tắt gió rít theo độ cao và hiệu ứng âm thanh.',
      'Thông báo từ Admin hiện nổi bật ngay giữa màn hình trong 4 giây rồi tự động tắt.',
      'Cảnh báo riêng tới từng người chơi hiển thị ở giữa màn hình và chỉ tắt khi người chơi bấm OK.',
      'Hoàn thiện Phòng Máy Tính Admin 3D (16 máy) với radar trực tiếp, Quan sát 3D, Cảnh báo, Kick và Ban.',
    ],
  },
  {
    version: 'v2.5 · Map Phòng Máy Tính Admin 3D & Hệ Thống 2 Phòng',
    dateLabel: 'Đã ra mắt',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Game gồm 2 phòng riêng biệt: Phòng 1 (Núi Bà Đen & Di Tích) và Phòng 2 (Phòng Máy Tính Admin 3D).',
      'Admin có bản đồ 3D Phòng Máy Tính riêng với 16 máy trạm hiển thị radar trực tiếp từng người chơi, dãy tủ server, bàn chỉ huy và cổng dịch chuyển.',
      'Đi lại gần từng máy tính trong Phòng Máy Admin 3D hoặc bấm vào màn hình để Quan sát 3D, Kick, Ban và Gỡ Ban ngay lập tức.',
    ],
  },
  {
    version: 'v2.4 · Hệ Thống Tài Khoản & Cổng Admin',
    dateLabel: 'Đã ra mắt',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Đăng ký & Đăng nhập bằng Tên tài khoản + Mật khẩu được mã hóa an toàn trên máy chủ (hoặc vào nhanh chế độ Khách).',
      'Cổng Admin — Phòng Quản Lý Đa Máy Tính hiển thị màn hình radar trực tiếp từng người chơi đang online.',
      'Admin có thể Quan sát trực tiếp 3D theo góc nhìn người chơi, gửi thông báo toàn phòng, Kick hoặc Ban / Gỡ Ban tài khoản.',
      'Thêm Bảng "Có gì mới" để theo dõi nhanh các bản cập nhật.',
    ],
  },
  {
    version: 'v2.3 · Ném Đá Đánh Giỡn & Sửa Xe Điện',
    dateLabel: 'Cập nhật trước',
    badge: 'bg-[#a8cf8c]/25 text-[#c7eba9]',
    items: [
      'Ném đá đánh giỡn bằng [Q / Click] với viên đá 3D, hiệu ứng vung tay, tia lửa va chạm và bộ đếm lượt trúng.',
      'Người chơi khác trong phòng thấy ngay động tác ném đá và huy hiệu "Ném đá" / "Trúng đá!" trên đầu.',
      'Sửa triệt để lỗi "xe điên": xe điện tham quan đi vòng đại lộ bằng phẳng với tốc độ êm ái, không còn vọt tốc hay kẹt công trình.',
    ],
  },
  {
    version: 'v2.2 · Núi Bà Đen 986m, Cáp Treo & Tối Ưu Win 7',
    dateLabel: 'Nền tảng 3D',
    badge: 'bg-white/12 text-[#dfd8c7]',
    items: [
      'Bản đồ Núi Bà Đen 986m, Cáp Treo 3 nhà ga có hiệu ứng ngồi ngắm cảnh, Tượng Phật Bà Tây Bổ Đà Sơn và Khu Di Tích Lịch Sử Việt Nam.',
      'Chế độ Win 7 · FPS Cao giảm độ phân giải kết xuất & tối ưu bóng đổ cho máy cấu hình thấp.',
      'Sửa lỗi xuyên tường, xuyên tòa nhà, cầu gỗ và lan can hồ.',
    ],
  },
];

export function WhatsNewModal({ open, onClose }: WhatsNewModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bảng Có gì mới"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c140d]/78 p-4"
    >
      <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#eed796]/30 bg-[#172418] p-5 sm:p-6 text-[#f7f3e8] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eed796]/18 text-[#eed796]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#fbf7ec]">
                Có gì mới?
              </h2>
              <p className="text-xs text-[#c7cfc0]">
                Nhật ký nâng cấp Núi Bà Đen &amp; Di Tích Lịch Sử 3D
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng Có gì mới"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-[#ebe4d3] hover:bg-white/15 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          {RELEASES.map((release) => (
            <section
              key={release.version}
              className="rounded-xl border border-white/12 bg-[#101a11]/85 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#fbf7ec]">{release.version}</h3>
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${release.badge}`}>
                  {release.dateLabel}
                </span>
              </div>
              <ul className="mt-2 space-y-1.5 text-xs text-[#ddd5c4]">
                {release.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 leading-relaxed">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#eed796]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            data-testid="whats-new-close-btn"
            onClick={onClose}
            className="rounded-lg bg-[#eed796] px-4 py-2 text-xs sm:text-sm font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
