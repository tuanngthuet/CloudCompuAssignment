# Load scenarios

[Runbook](../../docs/testing/load-test.md). `catalogue.js` kiểm tải danh sách; `booking.js` kiểm đăng nhập, admission, hold, confirm/cancel; `ecs-scaling.js` tạo tải cho demo hai tầng scaling. Chỉ chạy trên host được phép với dữ liệu synthetic. Kết quả local không xác minh AWS autoscaling.

`platform.js`: profile mặc định target 100 VU slot/15 phút, profile low 12 VU slot/5 phút. Queue disabled mặc định giữ bài 30 RPS gốc; `PLATFORM_QUEUE_MODE=enabled` dùng join/heartbeat/leave, khoảng 34 RPS target hoặc 5 RPS low khi grant ngay. Xem yêu cầu dữ liệu và session private trong runbook.

`booking.js` có hai chế độ: `SESSIONS_FILE` dùng phiên synthetic B2 được cấp sẵn, hoặc `ACCOUNTS_FILE` đăng nhập như trước khi không truyền file session. Chế độ session cần `SESSION_EXPIRES_AT` là hạn sớm nhất có timezone từ manifest B2 (hoặc `expires_at` cho từng bản ghi), đủ cho `DURATION` cộng 5 phút. Mỗi VU dùng một token riêng; script kiểm `/me`, CSRF và `seat_id`. File private không đưa vào Git. Xem [quy trình C2](../../docs/assessment/performance/runbook.md#c2--chuẩn-bị-session-và-smoke-script).

C3: [báo cáo/lệnh chạy](../../docs/assessment/performance/aws-business-preflight-20261122.md). Fargate runner chọn `platform-low` trước, rồi mới cân nhắc `platform`; cả hai dùng queue enabled và không thay policy production. `platform.js` vẫn có mode disabled cho phép so sánh bài gốc. Workflow dùng `reservation_id` từ confirm để cancel. Admission chạy `booking.js` với `REQUIRE_QUEUE_ENABLED=1` để chặn nhầm queue off. `ecs-scaling.js` chạy riêng từng mức 60/100/150/200 VU, giữ 15–25 phút; đây là tải VU, không phải arrival rate. Raw k6 chỉ lưu private, sau đó dùng `summarize-c3.mjs` tạo CSV/SVG đã làm sạch. Không chạy khi thiếu preflight hoặc dùng session B2 hết hạn.
