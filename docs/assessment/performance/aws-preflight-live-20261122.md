# C3 — AWS preflight 22/11/2026 (Mechanic 22)

**Kết quả: PASS cho việc trình duyệt Baseline 5 VU; Baseline chưa chạy.** Kiểm tra bằng profile `tv2-compute`, account `403030570855`, region `ap-southeast-2`. Workspace và bộ công cụ hiện ở nhánh `assessment/load-resilience`; Fargate preflight đã chạy lại và PASS trên nhánh này. Tài liệu này ghi trạng thái tại thời điểm kiểm, không thay thế kiểm tra TTL/health ngay trước lúc gửi tải.

| Điều kiện | Kết quả và bằng chứng |
| --- | --- |
| Windows Time | **PASS** — `w32tm /query /status` sau đồng bộ: Leap Indicator 0, Stratum 5, source `time.windows.com,0x9`, Last Successful Sync 02:16:25 ICT ngày 22/11. |
| AWS identity | **PASS** — STS account `403030570855`, user `tv2-compute`. |
| Gói Mechanic | **PASS** — `demo-load-mechanic22` tại `.local/assessment/demo-load-mechanic22/`; 100 mapping/100 phiên, 100 token và CSRF riêng, bốn vùng × 25 user; hash của ba file runtime khớp `handoff-status.private.json`, ID khớp `evidence/assessment/demo-load-mechanic22/results.json`. Smoke verified 100 user. Hạn sớm nhất 08:38:38 ICT ngày 22/11; trước mỗi bài phải còn ít nhất hai giờ. ZIP bên ngoài chưa có sidecar `.sha256` độc lập. |
| Ca và endpoint | **PASS** — GET `/readyz` và `/lab-sessions/bc3967ba-bb2c-528e-be60-a4eac4b8c15c/seats` đều HTTP 200; 4/4 vùng available, 180/180 suất còn lại lúc 02:23:55 ICT. |
| ECS API / worker | **PASS** — API desired/running/pending 2/2/0, worker 1/1/0, rollout COMPLETED; `EMAIL_BACKEND=disabled`. Hai API task RUNNING/HEALTHY, cùng image digest, chia hai AZ. |
| EC2 ASG / ALB | **PASS** — `labseat-lab-app` desired/in-service 4/4, min/max 2/6, không có process suspended; bốn EC2 running, mỗi AZ hai máy. Hai ALB target healthy. Không thay desired capacity. |
| RDS / CloudWatch | **PASS** — RDS `labseat-lab` available, Multi-AZ. ECS CPU trung bình 2,55%, memory 33,63% ở bucket 02:21 ICT. RDS 8 connections, CPU 3,14% ở bucket 02:29 ICT. 14 alarm tiền tố `labseat-` đều OK tại lần kiểm. Metric CloudWatch có độ trễ; cần ghi lại baseline sát giờ chạy. |
| Fargate quota / quyền dừng | **PASS** — quota On-Demand 30 vCPU; trước preflight có 0 Fargate task running. IAM simulation trả allowed cho `ecs:RunTask`, `ecs:StopTask`, `ecs:RegisterTaskDefinition`, `iam:PassRole`, `s3:PutObject`. Runner được cấu hình một Fargate task 2 vCPU/4096 MiB, ngoài ASG ứng dụng. |
| Linux k6 và Fargate preflight | **PASS** — archive k6 v2.4.0 Linux amd64 từ Grafana GitHub, SHA-256 `5a5ecf23529ccf93135bc7e5b0c1cd5126ecf5f2672e22eed1556a0ab74abb87` khớp digest phát hành. Binary ELF64 x86_64 tại `.local/assessment/c3-aws-mechanic-20261122/k6`. Fargate preflight trên `assessment/load-resilience`: task `41351f63aeba4f37b179d8cb26cfb449` STOPPED, exit 0; `run.json` PASS, k6 v2.4.0 linux/amd64, clock SYNCHRONIZED, ClockErrorBound 1,36 ms, `/readyz` OK. Pha preflight không chạy k6 load script. |

Kết quả AWS chi tiết và receipt Fargate được giữ private dưới `.local/assessment/c3-aws-mechanic-20261122/`. Bản backup gốc đã được restore kiểm tra lại theo receipt công khai của batch; đó không phải snapshot production mới tại giờ bàn giao.

## Lệnh Baseline để phê duyệt (chưa thực thi)

Chạy từ repository trên nhánh chứa `cloud-runner.ps1` và `bundle_io.py`, với Python `.venv` trong PATH:

```powershell
$env:PATH = (Resolve-Path '.venv/Scripts').Path + ';' + $env:PATH
& '.\scripts\assessment\observability\cloud-runner.ps1' -Stage Start -Phase baseline -Batch demo-load-mechanic22 -Run c3-aws-mechanic-20261122 -Profile tv2-compute -K6BinaryPath '.local/assessment/c3-aws-mechanic-20261122/k6'
```

Baseline chạy `catalogue.js` **5 VU, 7 phút** (ramp 1 phút, giữ 5 phút, ramp down 1 phút), chỉ GET `/events`, `/lab-sessions`, `/healthz` trên `https://labseat.id.vn`. Kết quả k6 phải đạt HTTP error <1% và p95 <1000 ms. Runner dừng k6 nếu HTTP 5xx >5% trong cửa sổ hai phút sau 120 giây, nếu đồng hồ Fargate mất đồng bộ, hoặc khi quá thời hạn pha tối đa 40 phút; operator có quyền `ecs:StopTask`. Giới hạn tài nguyên là một task Fargate 2 vCPU/4 GiB; không tăng mức tải nếu thấy HTTP 500 hoặc lỗi nghiêm trọng. Trước khi chạy lại, xác nhận STS, Windows/Fargate clock, TTL ≥2 giờ, ECS/ASG/targets/alarms và không có task của cùng run còn chạy. Lệnh này cần người dùng phê duyệt riêng vì gửi tải vào production.

Các lần thử đầu của Fargate preflight dừng trước khi khởi chạy task do cú pháp Python trên Windows PowerShell và UTF-8 BOM của AWS CLI JSON. Đã sửa trong `cloud-runner.ps1`/`bundle_io.py`; lần preflight sau đó PASS. Không có Baseline hoặc bài tải production nào được chạy trong lượt này.
