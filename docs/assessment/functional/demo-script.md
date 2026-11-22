# B3 — Kịch bản demo trên ca IELTS có sẵn

Theo đúng [B3 trong sprint](../../sprints/ke-hoach-nghiem-thu-4-ngay.md#b3-kiểm-thử-chức-năng-regression-và-demo). Website: https://labseat.id.vn. Giữ luồng9bước student → admin/staff check-in, chuyển ca chính từ SAT sang **IELTS** theo yêu cầu. Dùng ca/tài khoản có sẵn, không tạo ca demo mới.

## Phạm vi hiện hành —22/11/2026

Quay **Thi IELTS - ca demo**. SAT vẫn giữ mở đăng ký theo yêu cầu trước, nhưng video này chọn IELTS. Các ca tải riêng hoặc ca thử đã thu hồi không dùng trong video.

## 1. Dữ liệu và chuẩn bị

- Ca: **Thi IELTS - ca demo**, lịch `2719e80f-5c3d-5cb6-8fc9-f99e06557762`, phòng sơ đồ `4f800ad3-ea01-5385-a67a-7f8ef8d243be`. Giờ thi **02:14–04:14 ngày23/11/2026**, giờ Việt Nam; đăng ký mở đến **01:59:27 ngày23/11/2026**, trước giờ thi15phút. Chỉ close_at được gia hạn, không đổi giờ thi/phòng/sơ đồ/vé.
- Dùng **student475** đăng nhập bằng mật khẩu riêng bạn đã chọn sau reset. Readbackproduction16:19 ngày22/11: student475 chưa có vé IELTS, nên có thể quay giữ/xác nhận mới từ đầu. Vé SATCONFIRMED có sẵn của student475 được giữ nguyên, không hủy để quay IELTS. Kiểm lại trạng thái trước khi quay nếu đã có người thao tác sau mốc trên.
- **student476** dùng trình duyệt thứhai để quan sát realtime hoặc quay giữ rồi hủy **giữ chỗ**, không phải hủy ca thi. Chọn cùng ca IELTS; hai context/tài khoản độc lập. Nếu quay đặt vé chính bằng tài khoản khác, toàn bộ QR/check-in/CSV phải theo đúng tài khoản đó.
- StaffIELTS: **staff02 — Trương Gia Bảo**, tài khoản `b1-b1b2-20261117a-staff02`, đã được phân công đúng lịch. **Admin01** dùng quản trị/mở check-in/CSV. Không dùng staff04 của SAT để quét IELTS. Credentials ở bộ tài khoảnprivate B1/B2; không quay mật khẩu/filecredentials.
- Điện thoại iPhoneXR/Safari: ghi phiên bản OS/browser thực tế; quét bằng nút **Quét QR trong LABSEAT**, không dùng ứng dụng Camera ngoài website thay cho bước kiểm.
- Email Brevo đã bật: worker11, rolloutCOMPLETED/1running/0pending kiểm16:15 ngày22/11; không có thư thử được gửi trong bước chuẩn bị. Student475 dùng inbox đã xác minh do bạn kiểm soát, xác nhận Inbox/Spam sau đặt vé hoặc gửi lại vé. Các thư thử B3 tính trong tổng hạn mức20thư của sprint. Không coi bật backend hoặc provideraccepted là bằng chứng thư đã vàoInbox.
- Readback16:19: check-inIELTS đang **đóng**; admin sẽ chủ động mở ở bước4 và trả về trạng thái ban đầu sau quay.

## 2. Video B3 do người dùng cung cấp: student → admin/staff check-in

| Bước | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| 1 | Student đăng nhập, mở IELTS, đối chiếu lịch/poster/sơ đồ và chọn phòng còn chỗ. | Đúng ca/phòng, hiển thị khả dụng. Nếu xuất hiện admission/hàng chờ thì quay cả bước được cấp lượt. |
| 2 | Giữ suất; browser độc lập quan sát cùng ca. | Có thời hạn giữ; số chỗ trên browser kia cập nhật không reload. Có thể dùng student476 để quay hủy giữ và trả chỗ ở clip riêng. |
| 3 | Xác nhận đăng ký, mở vé của đúng student đó. | Vé CONFIRMED, ca/lịch/phòng khớp; có QR trên website; khi quay email thì mở thưIELTS vừa nhận và đối chiếu cùng vé, ca/phòng, Inbox/Spam. Vé mới phải thuộc IELTS và đúng student475 đang quay; không dùng vé SAT có sẵn. |
| 4 | Admin ghi cấu hình check-in ban đầu, chọn đúng IELTS. Chủ động mở check-in để demo trước giờ thi. | Trạng thái mở đúng lịch; không sửa ngày ca hoặc sơ đồ/sức chứa. |
| 5 | Staff02 trên điện thoại chọn IELTS → Quét QR → cấp quyền camera → quét vé trên laptop. | Camera thật mở; tra đúng thông tin vé, chưa tự check-in. |
| 6 | Đối chiếu rồi bấm Xác nhận check-in một lần. | Thành công; vé chuyển CHECKED_IN. |
| 7 | Quét lại cùng QR trong LABSEAT. | Báo đã check-in, không tạo lượt mới. |
| 8 | Student tải lại vé; admin mở đúng lịch trong Danh sách đăng kí và Xuất CSV. | Vé/dòng CSV đúng trạng thái/phòng/tài khoản. Che thông tin người khác khi quay. |
| 9 | Admin trả lại cấu hình check-in như trước khi quay. | Đối chiếu đã phục hồi. Readback16:19 ngày22/11 đang đóng, chế độ tự đóng theo end_at; ưu tiên baseline thực tế vừa ghi trước khi quay. |

Giữ lỗi và kết quả thực tế nếu xảy ra; không cắt dựng thành thành công. Bản nộp che mật khẩu, CCCD, link auth và QR còn hiệu lực. Không có thời lượng video hoặc số ảnh bắt buộc được mục B3 quy định.

## 3. Ảnh người dùng đã cung cấp

Các ảnh/bài kiểm SAT bên dưới là bằng chứng lịch sử, không đổi nhãn thành IELTS. Video mới phải ghi ca IELTS thực tế.

1. **Thư xác nhận SAT có QR và nhãn Inbox**: chứng minh thư vé hiển thị đúng ca/lịch/phòng/QR. Bản gốc có QR còn hiệu lực giữ private; bản dẫn xuất đã che QR/mã đăng ký được thêm vào report theo yêu cầu người dùng. Không thay đổi bản gốc.
2. [Reset thành công](../../../evidence/assessment/20261119T034356Z-b3-functional/screenshots/password-reset-success.png): trang ghi “Đã đặt lại mật khẩu. Đăng nhập để tiếp tục.” Không có mật khẩu hoặc URL auth trong khung ảnh.

Nguồn và hash hai ảnh ở [manifest.json](../../../evidence/assessment/20261119T034356Z-b3-functional/manifest.json). Người dùng đã xác nhận đăng nhập bằng mật khẩu tự chọn; server challenge consumed/session cũ revoked là bằng chứng bổ sung, không nhận ảnh reset đơn lẻ là bằng chứng login thành công.

## 4. Còn cần ảnh nào?

Sprint không yêu cầu ảnh riêng cho từng case nếu đã có bằng chứng kiểm thử hoặc video rõ ràng. Ưu tiên bổ sung **video bước 1–9**, gồm camera thật và check-in/lặp.

- Nếu video chưa rõ kết quả trên điện thoại: chụp màn hình **check-in thành công** và **quét lại báo đã check-in**.
- Nếu chưa có đoạn đăng nhập sau reset: có thể chụp trang đã đăng nhập đúng student475, che thông tin nhạy cảm. Đây là bổ sung cho xác nhận người dùng/server đã có, không phát sinh bài reset mới.
- Realtime hai browser và danh sách/CSV có thể xuất hiện trong video; không bắt buộc chụp thêm ảnh trùng nội dung.
- Không dựng ảnh cho các cửa sổ tải/fault/restore chưa chạy. Khi nhóm có lịch, B3 lấy probe nghiệp vụ và bảy invariants đúng trước/sau cửa sổ đó.

## 5. Đối chiếu các bài còn lại

Ma trận [test-cases.csv](test-cases.csv) và [report.md](report.md) lưu quyền UI/API ba vai, CRUD, admission/heartbeat/expiry, replay/race, hết hạn/hết chỗ/trùng lịch, QR sai/đóng/lặp và CSV. Video thao tác tay không thay test race hoặc truy vấn invariants.

UI ba vai và sai lịch đã bổ sung bằng hai lịch SAT có sẵn, không tạo ca; payload QR được nhập qua ô lookup nên không gọi đó là lần quét camera mới. Cửa sổ email thật bổ sung trước đó có hai thư DELIVERED, Inbox do người nhận xác nhận; khi đó email đã tắt lại. Ngày22/11 mở Brevo cho video theo yêu cầu mới. X01 đã có nghiệp vụ trước/sau C3 và hồi phục; X02/X03 vẫn chờ fault/restore, không dùng video thay các bài này.

Video do người dùng cung cấp sau. Báo cáo sẽ ghi link kho nhóm, thời lượng và quyền truy cập khi nhận được; hiện chưa có link/video để nghiệm thu V01. Không tạo thêm video trong lần dọn output này.
