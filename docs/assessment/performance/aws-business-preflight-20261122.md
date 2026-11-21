# Business Load AWS — preflight 22/11/2026

**Preflight lại lúc 03:54–03:58 ICT: PASS để trình phê duyệt phase `platform-low` 12 VU/5 phút; chưa gửi tải production.** Queue bật được hỗ trợ trong script đã cập nhật. Bài mức mục tiêu chỉ được xem xét sau kết quả mức thấp và điều tra lỗi 502. Không thay đổi queue policy hoặc cấu hình production. Bằng chứng AWS là snapshot tại thời điểm kiểm; cần kiểm TTL/health lần cuối ngay trước khi chạy sau phê duyệt.

## Điều kiện và bằng chứng

| Điều kiện | Kết quả |
| --- | --- |
| Nhánh / AWS | `assessment/load-resilience`; `aws sts get-caller-identity --profile tv2-compute` hợp lệ, account `403030570855`, region `ap-southeast-2`. |
| Đồng hồ | `w32tm /query /status`: Leap Indicator 0, Stratum 5, `time.windows.com`, đồng bộ lần cuối 02:16:25 ICT. |
| Phiên Mechanic | `demo-load-mechanic22` ready; 100 mapping, 100 token và CSRF riêng. Kiểm tra trực tiếp read-only `GET /me` qua production lúc 03:54:43 ICT: **100/100 HTTP 200**, user khớp mapping, active/verified. Hạn sớm nhất 08:38:38 ICT, còn khoảng 4 giờ 44 phút khi kiểm. Công cụ chạy tải còn kiểm TTL >=2 giờ trước khi khởi chạy. |
| Ca Mechanic | `bc3967ba-bb2c-528e-be60-a4eac4b8c15c` tồn tại; `GET /lab-sessions/{id}/seats` trả 200, 4/4 vùng available, tổng 180/180 chỗ còn lại. Cửa sổ mở đăng ký đủ cho bài 5 phút. |
| API / worker / email | ECS API desired/running/pending 2/2/0, worker 1/1/0, rollout COMPLETED; task definition worker có `EMAIL_BACKEND=disabled`. |
| EC2 / ALB | ASG `labseat-lab-app` desired/in-service/healthy 5/5/5, min/max 2/6; ALB `alb-labseat-lab` active, 2/2 target healthy. Không thay capacity. |
| CloudWatch | 14 alarm `labseat-` đều OK. Bucket ECS 03:53 ICT: API CPU average 2,78%, maximum 4,53%; memory average 26,19%, maximum 35,16%. Không có datapoint ALB 502/5xx trong cửa sổ 03:25–03:55 ICT; đây không phải bằng chứng lỗi cũ đã được giải thích, và metric có độ trễ. |
| Fargate / k6 | Không có runner Fargate đang chạy. Baseline đã chứng minh một task 2 vCPU/4 GiB chạy ngoài ASG, k6 v2.4.0 Linux amd64, kết thúc STOPPED/exit 0. Hash binary hiện tại khớp input Baseline; ELF64 x86-64. Quota On-Demand 30 vCPU; IAM simulation cho `ecs:RunTask`, `ecs:RegisterTaskDefinition`, `ecs:StopTask` đều allowed. |
| Admission policy | **PASS** — `queue_policy.enabled=true`, capacity 10, thời gian chọn ghế 120 giây, heartbeat 5 giây, grace 60 giây, policy version 15. `GET /readyz/queue` trả `ready`. Kiểm lại ngay trước tải. |

## HTTP 502 của Baseline

K6 ghi 1 HTTP 502 trên `GET /lab-sessions` lúc 02:54:43,9 ICT, trong 7.569 request. CloudWatch cùng bucket có `HTTPCode_ELB_502_Count=1`, `HTTPCode_ELB_5XX_Count=1`, không có datapoint target 5xx. Đọc 435 sự kiện API log trong sáu giây quanh request không tìm thấy status 5xx, ERROR hoặc Exception. Theo [định nghĩa metric AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-cloudwatch-metrics.html), ALB tạo phản hồi 502 này; không đủ dữ liệu kết luận target/kiểu lỗi kết nối cụ thể. [AWS nêu nhiều nguyên nhân 502 có thể xảy ra](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html). ALB access logging đang tắt, không bật trong lượt này. Từ 02:58 đến 03:30 không thấy datapoint ALB 502/5xx mới; chưa có bằng chứng tái diễn, nhưng căn nguyên vẫn chưa xác định. Xem thêm [báo cáo Baseline](./aws-baseline-live-20261122.md).

## Vì sao bản cũ yêu cầu tắt queue

Contract giữ chỗ gọi `guard` Redis khi policy bật. Nếu user chưa có lượt `ADMITTED`, `POST /holds` trả 409 `queue_waiting` hoặc `queue_expired`. Bản `platform.js` cũ tạo hold trực tiếp và đòi cả ba POST trả 200; vì vậy nó chặn từ setup khi queue bật để không báo sai toàn bộ workflow là lỗi nghiệp vụ. Tài liệu C3 cũ tách bài Platform (queue off) và Admission (queue on) để đo riêng. API thực tế có `POST /lab-sessions/{id}/queue/join`, `/heartbeat`, `/leave`; phản hồi có trạng thái `WAITING`, `ADMITTED`, `EXPIRED`, `DISABLED`, thời hạn lượt và nhịp heartbeat. Khi hold thành công, admission được consume sau DB commit. Tham chiếu `app/modules/queue/router.py`, `app/infrastructure/redis/admission.py`, `app/modules/booking/service.py`, `app/queue_scripts/admission.lua`.

## Kịch bản queue-aware đã chuẩn bị

`scripts/load/platform.js` nay có chế độ `PLATFORM_QUEUE_MODE=enabled`. Setup xác nhận policy bật và `/readyz/queue=ready`. Mỗi workflow gọi `join`, nếu `WAITING` thì heartbeat theo nhịp server (tối đa 5 giây), chỉ tạo hold khi nhận `ADMITTED` còn hạn ít nhất 3 giây, rồi confirm/cancel. Cuối workflow gửi `leave` để giải phóng entry còn lại. Chờ tối đa 15 giây; hết thời gian chờ được ghi là lỗi và không tạo hold. `DISABLED`, `EXPIRED`, lỗi HTTP hoặc lease thiếu/hết hạn không được coi là cấp lượt. Queue latency và thời gian chờ đo tách khỏi p95 của ba thao tác booking. Không cần tắt queue production.

| Phase | Tải cấu hình | Ước tính khi không phải chờ queue |
| --- | --- | --- |
| `platform-low` — chạy trước | 5 phút; 8 read VU slot, 4 write VU slot; 4 GET/s và 1 workflow/5s | Khoảng **5 RPS**, 60 workflow, 1.500 request cộng setup; heartbeat khi phải chờ sẽ làm RPS tăng. Chỉ kiểm 12 user/session riêng trong setup. |
| `platform` — chỉ sau gate mức thấp | 15 phút; 60 read VU slot, 40 write VU slot; 24 GET/s và 2 workflow/s | Khoảng **34 RPS**, 1.800 workflow, 30.600 request cộng setup; heartbeat khi phải chờ sẽ làm RPS tăng. Kiểm đủ 100 user/session riêng trong setup. |

Mỗi workflow thành công khi queue bật có ít nhất năm HTTP request: join, hold, confirm, cancel, leave. Bài mức thấp kiểm cả chức năng queue và booking nhưng **không thay thế** bài Platform 30 RPS theo kế hoạch cũ, vì overhead queue làm mức mục tiêu thành khoảng 34 RPS. Nếu cần số 30 RPS tổng chính xác, nhóm phải phê duyệt lại rate mục tiêu thay vì gọi bài queue-aware này là 30 RPS.

VU slot là giới hạn concurrency cấu hình, không chứng minh từng slot luôn hoạt động. K6 constant-arrival-rate sẽ ghi dropped iterations nếu queue chờ lâu làm hết VU. Trước tải, setup còn xác nhận ca mở đủ thời gian, chỗ còn đủ, TTL phiên và `/me` hợp lệ.

Tất cả POST dùng đúng `session_id` Mechanic và `seat_id` theo mapping synthetic. GET `/events` chỉ đọc; không có POST vào ca demo gốc. Kiểm 100 mapping xác nhận chỉ một Mechanic session/event, khác event demo gốc; bằng chứng trước đó ghi demo invariants verified. Nếu confirm/cancel lỗi sau khi tạo hold, script thử `POST /reservations/{hold_id}/cancel` trước khi rời queue; router dùng cùng reservation ID cho hold và cancel. Cleanup là best effort: nếu API/DB cũng lỗi ở request cleanup, cần đối soát hold/confirmed của ca synthetic và đối chiếu bất biến demo read-only với Người 2 trước khi tăng tải.

Ngưỡng k6: lỗi nghiệp vụ bất ngờ `<1%`, p95 đọc `<500 ms`, p95 **booking** ghi `<1000 ms`, queue timeout `=0`, dropped iterations `=0`. Runner tự dừng k6 của hai phase Business Load khi xuất hiện **HTTP 5xx đầu tiên** trong NDJSON (kiểm 10 giây/lần), mất đồng bộ Fargate clock, hoặc quá 15 phút từ lúc k6 bắt đầu ở low / 30 phút ở target. Ngưỡng cũ 5xx `>5%` trong cửa sổ 2 phút sau 120 giây và trần 40 phút vẫn áp dụng cho các phase tải khác. Nếu queue chờ quá 15 giây, 409/429/503 bất ngờ, lỗi confirm/cancel, hay p95 vượt ngưỡng: dừng tăng tải và điều tra; không tự chạy phase tiếp. `ecs:StopTask` là thao tác dừng khẩn cấp theo task ARN trong receipt.

Gate nâng từ low lên target còn yêu cầu số workflow started/completed/confirmed/cancelled đối khớp, không có HTTP 5xx, queue timeout hoặc dropped iteration, ECS/ASG/ALB/CloudWatch khỏe sau khi tải kết thúc, email tiếp tục disabled, ca Mechanic không còn hold/confirmed synthetic ngoài dự kiến và bất biến demo do Người 2 xác nhận. Lỗi 502 Baseline chưa có căn nguyên; low là phép thử có ngưỡng dừng chặt, **không phải bằng chứng tự động cho phép target**.

Runner chỉ yêu cầu **một Fargate task 2 vCPU/4 GiB**, không tăng ASG bằng tay. Tài nguyên tính cho chính thời lượng k6 low 5 phút = 0,167 vCPU-giờ + 0,333 GiB-giờ. Runner dừng k6 sau tối đa 15 phút kể từ Popen và có SIGALRM sau 19 phút kể từ khi Python container bắt đầu. Lệnh `Start` hiện gắn watchdog ngoài: theo dõi ECS mỗi 15 giây, yêu cầu `StopTask` nếu sau **20 phút kể từ RunTask** task chưa STOPPED; nếu lệnh kết thúc lỗi trong lúc theo dõi, `finally` cũng yêu cầu StopTask. Đây là giới hạn thực thi hai lớp, nhưng không phải AWS-side absolute TTL nếu máy điều khiển chết trước khi container bắt đầu. Bắt đầu tính cước từ lúc kéo image đến khi task dừng; S3, CloudWatch Logs, mạng, SQS, RDS và EC2 scale-out cũng có thể phát sinh chi phí. AWS Budget hiện có mức 100 USD, báo `ActualSpend=0 USD` nhưng **0 action**; số liệu này không chứng minh số dư hiện tại hoặc tự dừng task. Pricing API trong phiên này không có credentials ở `us-east-1`, nên chưa xác minh đơn giá Sydney và không công bố số USD giả định. [AWS mô tả cách tính Fargate](https://aws.amazon.com/fargate/pricing/) và [cơ chế Budget Actions](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-controls.html).

## Lệnh đề xuất — chưa thực thi

**Chạy low trước.** Chỉ sau khi preflight được chạy lại ngay trước bài (đặc biệt policy/ready, 100 phiên/TTL, ECS/EC2/ALB/CloudWatch/email) và người dùng phê duyệt gửi tải production. Không tự thay đổi admission policy.

```powershell
$env:PATH = (Resolve-Path '.venv/Scripts').Path + ';' + $env:PATH
& '.\scripts\assessment\observability\cloud-runner.ps1' -Stage Start -Phase platform-low -Batch demo-load-mechanic22 -Run c3-aws-mechanic-20261122 -Profile tv2-compute -K6BinaryPath '.local/assessment/c3-aws-mechanic-20261122/k6'
```

Lệnh `Start` sẽ đóng gói private input, tải lên S3, đăng ký task definition, khởi chạy Fargate task thật và giữ terminal theo dõi đến khi STOPPED (hoặc watchdog yêu cầu StopTask). Sau đó dùng cùng script với `-Stage Collect -Receipt <receipt.private.json>` để lưu `summary.json`, `metrics.ndjson`, `runner.csv` và `run.json`. Chỉ đề xuất phase `platform` sau khi low đạt mọi gate, HTTP 502 không tái diễn và nhóm chấp nhận phần căn nguyên 502 chưa xác định. Chưa chạy bất kỳ bước `Start` hoặc `Collect` nào cho hai phase Business Load trong lượt này.

Nếu cần dừng thủ công, lấy task ARN từ receipt của chính phase đang chạy; kiểm lại `run`, `phase` và ARN trước khi gọi:

```powershell
$receipt = Get-Content '.local/assessment/c3-aws-mechanic-20261122/<platform-low-receipt.private.json>' -Raw | ConvertFrom-Json
aws ecs stop-task --cluster labseat-lab --task $receipt.task_arn --reason 'Business Load stop gate' --profile tv2-compute --region ap-southeast-2
```
