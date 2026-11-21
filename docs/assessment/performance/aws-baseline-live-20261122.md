# AWS Baseline 5 VU — 22/11/2026

**Kết quả: đạt ngưỡng k6, cần điều tra một HTTP 502 trước khi nâng tải.** Chạy thực tế trên `https://labseat.id.vn` bằng một task Fargate độc lập với ASG ứng dụng, profile `tv2-compute`, region `ap-southeast-2`, nhánh `assessment/load-resilience`. Không chạy bài tải tiếp theo trong lượt này.

## Bài chạy và kết quả

| Mục | Kết quả |
| --- | --- |
| Thời gian | 02:50:41–02:57:42 ICT, ngày 22/11/2026; 1 phút tăng lên 5 VU, 5 phút giữ, 1 phút giảm |
| Tác vụ | GET `/events`, `/lab-sessions`, `/healthz` |
| Runner | Fargate 2 vCPU / 4 GiB; task `16f79b9c45854f29bb978ee134030c36` STOPPED, exit 0; k6 v2.4.0 linux/amd64; đồng hồ Fargate `SYNCHRONIZED`, error bound ban đầu 0,74 ms |
| Lưu lượng | 7.569 HTTP requests; trung bình 18,01 RPS trên toàn bộ bài; 2.523 iterations |
| Độ trễ HTTP | p50 31,75 ms; p95 269,55 ms; p99 450,60 ms; max 1.197,03 ms |
| Lỗi | 1/7.569 request = 0,0132%. Một HTTP **502** ở GET `/lab-sessions` lúc 02:54:43,9 ICT. CloudWatch `HTTPCode_ELB_502_Count` và `HTTPCode_ELB_5XX_Count` cùng ghi 1 ở bucket 02:54; `HTTPCode_Target_5XX_Count` không trả datapoint. |
| Ngưỡng k6 | `http_req_failed <1%` và p95 `<1000 ms`: đều đạt; runner báo `PASS`, không kích hoạt ngưỡng dừng 5xx. |

## AWS trong và sau tải

Collector chỉ đọc lấy 8 mẫu từ 02:52:52 đến 02:56:22 ICT, chu kỳ 30 giây; 504 hàng metric, 0 lỗi AWS API. Trong cửa sổ này ECS API giữ 2/2 task, CPU CloudWatch 57,45–77,10%, memory 33,69–33,73%; ASG 5/5 in-service và healthy; ALB 2 target healthy, 0 unhealthy; RDS 8 connections, CPU 4,56–7,38%. Giá trị CloudWatch theo bucket 60 giây, có độ trễ và có thể lặp giữa các mẫu.

ASG giảm desired 5→4 lúc **02:15:32** và tăng 4→5 theo capacity provider lúc **02:50:16**; cả hai đều trước khi k6 bắt đầu gửi request lúc 02:50:41. Vì vậy không quy các sự kiện ASG này cho Baseline. ECS API tăng desired lên 3 lúc 02:57:01 (trong phút cuối k6) rồi 4 lúc 02:59:01 (sau khi k6 kết thúc 02:57:42), đều theo policy CPU. Đây là phản ứng scale-out của API trong và ngay sau cửa sổ tải; sự kiện 02:59 có độ trễ metric/policy. Không tự chỉnh capacity.

Hai mẫu sau tải lúc 03:01:01 và 03:01:31 ICT ghi ECS API 4/4, pending 0, ASG 5/5 healthy, ALB 4 healthy/0 unhealthy. ECS CPU bucket 03:00 còn 2,64%, memory 24,65%; 14 alarm `labseat-` đều OK. GET `/readyz` và GET ca Mechanic đều HTTP 200; 4/4 vùng available, 180/180 chỗ còn lại lúc 03:01:45. Chưa có bằng chứng dữ liệu demo bị đổi trong Baseline chỉ đọc.

Đọc 435 sự kiện log API trong khoảng sáu giây quanh 02:54:43,9 ICT không thấy `status=5xx`, `ERROR` hay `Exception`. K6 ghi một 502; CloudWatch ghi đúng một `HTTPCode_ELB_502_Count` tại bucket 02:54, thuộc AZ `ap-southeast-2a`; AZ `ap-southeast-2b` không có datapoint. Không có datapoint `HTTPCode_Target_5XX_Count` cùng cửa sổ. Theo [định nghĩa metric của AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-cloudwatch-metrics.html), `HTTPCode_ELB_502_Count` là phản hồi 502 phát sinh tại ALB, không phải mã 5xx do ứng dụng target trả về. **Kết luận có bằng chứng:** lỗi quan sát được ở tầng ALB/đường kết nối ALB–target tại AZ `ap-southeast-2a`; chưa đủ dữ liệu để xác định cơ chế cụ thể (reset kết nối, phản hồi không hợp lệ, v.v.). [AWS liệt kê nhiều khả năng gây 502](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html). ALB access logging hiện `false`, nên không có bản ghi từng request để xác định target và error reason. Không thay đổi cấu hình logging trong lượt chỉ đọc này.

**Scale-in ECS đã xác minh:** lúc 03:17:36 ICT, policy request giảm API desired 4→3, activity `Successful`. Lúc 03:21:44, policy memory giảm 3→2, hoàn tất lúc 03:22:19. Đến 03:23:08, ECS API desired/running/pending = 2/2/0; ALB có 2 target healthy. Cả hai sự kiện đều sau khi k6 dừng lúc 02:57:42. Chính sách ECS cho phép scale-in với cooldown 180 giây; tại 03:17 cả ba alarm scale-in đã ở trạng thái `ALARM`.

**Scale-in EC2 chưa xác minh:** lịch sử ASG đến 03:23 không có activity giảm sau Baseline; desired/in-service vẫn 5/5. Lần ASG giảm 5→4 lúc 02:15 là sự kiện trước bài, không được tính là scale-in do Baseline. Cần tiếp tục quan sát ASG về 4 máy hoặc ghi nhận capacity provider duy trì 5 máy; không thay desired capacity bằng tay.

## Bằng chứng và bước tiếp

Artifact riêng của runner: `.local/assessment/c3-aws-mechanic-20261122/baseline-b5c38d917f/` (`run.json`, `summary.json`, `metrics.ndjson`, `runner.csv`, `console.private.log`); receipt và ECS task snapshot cùng namespace. Collector trong tải: `.local/assessment/20261121T195235Z-C1-9f5457/`; collector sau tải: `.local/assessment/20261121T200040Z-C1-7e64e5/`. Các đường dẫn `.local` là private và được Git ignore.

Trước khi đề xuất bài nghiệp vụ/hàng chờ/tăng tải: kiểm tra log ALB/API quanh 02:54:43,9 ICT để làm rõ HTTP 502; tiếp tục quan sát ECS/ASG scale-in và sức khỏe hệ thống; xác nhận lại hạn 100 phiên Mechanic và phối hợp Người 2 bảo toàn dữ liệu demo. Không tự động tăng tải khi còn lỗi 5xx chưa được giải thích.
