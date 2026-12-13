# AgriDocChain

## Demo cục bộ

Chạy `python3 server.py --port 8765` rồi mở http://127.0.0.1:8765/. Chọn một trong ba tài khoản demo và bấm Đăng nhập. Khi chưa có `deployment.json`, vận đơn và nhật ký được lưu trong IndexedDB theo trình duyệt và địa chỉ truy cập.

## Cấu hình Sepolia và IPFS

1. Chạy một node Kubo IPFS với API cục bộ ở `http://127.0.0.1:5001`. Nếu khác địa chỉ, đặt `AGRIDOC_KUBO_URL` khi chạy `server.py`.
2. Biên dịch `contracts/DocumentRegistry.sol` bằng Solidity 0.8.24. Triển khai lên Sepolia (chain ID 11155111), truyền địa chỉ ví hãng vận tải vào constructor và xác nhận trên MetaMask.
3. Sao chép `deployment.example.json` thành `deployment.json`. Điền địa chỉ hợp đồng vào trường `contract`. Thêm ba ánh xạ địa chỉ ví công khai vào `wallets` với khóa `demo-carrier`, `demo-exporter` và `demo-importer`. Ba địa chỉ cần khác nhau. Giữ `ipfsApi` là `/api/ipfs` khi dùng máy chủ đi kèm.
4. Chạy ứng dụng qua `server.py`. Chọn vai trò, kết nối đúng địa chỉ MetaMask và chuyển sang Sepolia. Mỗi ví cần ETH thử nghiệm để ký thao tác ghi lên hợp đồng. Bắt đầu bằng một mã vận đơn mới.
5. Phát hành, xác nhận thanh toán mô phỏng, yêu cầu chuyển giao, chấp nhận hoặc từ chối, giao lại và hoàn tất. Sau mỗi giao dịch, kiểm tra nhật ký và đối chiếu đường dẫn Sepolia Etherscan. Xem, tải, xác minh PDF không yêu cầu giao dịch.

Ở chế độ Sepolia, ứng dụng mã hóa PDF bằng AES-GCM trước khi gửi dữ liệu qua máy chủ tới IPFS. SHA-256 của file gốc, CID, các bên và trạng thái được ghi vào hợp đồng. Chỉ giao dịch thành công có sự kiện hợp lệ mới được đưa vào nhật ký On-chain. Xác nhận thanh toán chỉ là một cờ mô phỏng nghiệp vụ, không chuyển ETH hay gọi ngân hàng.

Backend đi kèm chỉ phục vụ tệp và chuyển tiếp IPFS trên localhost. Thông tin chi tiết, khóa giải mã, tài khoản demo và nhật ký cục bộ vẫn dùng chung IndexedDB của cùng một trình duyệt. Việc sử dụng độc lập từ nhiều thiết bị cần dịch vụ xác thực, phân phối khóa và đồng bộ bản ghi. Vận đơn tạo ở chế độ mô phỏng giữ chế độ cục bộ.
