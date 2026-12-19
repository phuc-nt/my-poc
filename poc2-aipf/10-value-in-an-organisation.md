# AIPF có giá trị ở đâu trong một tổ chức, so với team engineer dùng Claude Code

Ngày 2026-12-19. Tài liệu này trả lời ba câu hỏi của chủ dự án:

1. Coding agent chạy trên máy engineer (Claude Code, Codex) nhanh và chủ động hơn một cloud agent platform. Vậy
   trong một tổ chức, platform có giá trị ở chỗ nào?
2. Một cloud agent platform mẫu mực gồm những thành phần gì?
3. Nó đem lại gì so với một team engineer dùng Claude Code?

Căn cứ: các bài do chính những tổ chức đã tự xây platform công bố (Stripe, Ramp, Spotify, Runway, Checkout.com,
Microsoft .NET, OpenAI), ba nghiên cứu đo hiệu quả (METR, DORA, Faros), tài liệu chính thức của Claude Code, và số
đo từ các run thật của AIPF. Tài liệu 01, 02 và 04 viết hồi tháng 10, trước khi có số đo nào và chỉ xét sản phẩm
của các hãng; tài liệu này bổ sung phần còn thiếu. Nguồn và mức tin cậy của từng nguồn ở mục 8.

Bổ sung cùng ngày: mục 3.2, từ bốn ưu điểm chủ dự án nêu thêm (kết nối hệ thống của tổ chức, code không xuống
máy người, quản lý chi phí tập trung, DevOps cho cả tổ chức) và các ưu điểm cùng loại. Mục 7.1 chọn ra các thế
mạnh nên bổ sung cho AIPF, sau khi đối chiếu lại với code. Lần đối chiếu đó sửa một chỗ sai của bản đầu: AIPF đã
đo kết quả của run (mục Insights của console), không phải "chưa đo".

Cập nhật cuối ngày 2026-12-19: chủ dự án chọn làm ba trong bốn thế mạnh của mục 7.1 (mục 2, 3 và 4). Cả ba đã
được xây và deploy cho hai dự án và console chung. Cột "AIPF hiện nay" ở mục 3.2 và mục 4, đoạn cuối mục 7 và mục
7.1 đã sửa theo. Chưa có việc thật nào chạy qua ba tính năng này, nên chưa có số đo cho chúng.

## 0. Kết luận

- **Nhận xét của chủ dự án đúng.** Với một việc đơn lẻ có engineer ngồi làm, agent trên máy nhanh hơn và chủ động
  hơn. Số đo của AIPF và kinh nghiệm của các tổ chức khác đều xác nhận (mục 1). Platform không thắng ở điểm này, và
  không nên được bán bằng điểm này.
- **Giá trị của platform nằm ở chỗ khác: sự chú ý của con người.** Một engineer chỉ kèm được một, hai phiên agent
  trên máy. Platform nhận việc không cần ai ngồi kèm, chạy nhiều việc cùng lúc, và nhận việc từ người không có máy
  dev (PO, PM, designer, người trực).
- **Ở tầm tổ chức, chỗ nghẽn không còn là viết code.** Khi ai cũng có agent, lượng PR tăng mạnh, và việc dồn sang
  review, kiểm chứng, tích hợp và quyết định (mục 2). Platform là nơi tổ chức làm phần đó một lần cho mọi team:
  môi trường chuẩn, vòng tự kiểm, cổng duyệt, quyền, dấu vết, số đo.
- **Tập trung một chỗ còn đem lại các lợi ích về vận hành** (mục 3.2): nối sẵn với Jira, Slack, Confluence của tổ
  chức; code và credential không nằm trên máy người; chi phí quản lý một chỗ; vá lỗ hổng và nâng cấp cho mọi repo
  cùng lúc; người vào, người ra không phải cài hay thu máy; bằng chứng cho audit tự sinh ra.
- **Phần lớn các thành phần nay mua sẵn được.** Claude Code đã có cloud session, chạy theo lịch và theo sự kiện, tự
  review PR, quản trị theo tổ chức (mục 5). Một platform tự xây chỉ đáng khi tổ chức cần thứ riêng của mình: quy
  trình và cổng kiểm của mình, sổ việc và môi trường của mình, người không phải engineer giao việc, không phụ thuộc
  một hãng.
- **Hai cách không loại nhau.** Tổ chức nào trong các ví dụ cũng dùng cả hai: việc cần suy nghĩ, thiết kế thì
  engineer làm cùng agent trên máy; việc nhỏ, rõ, lặp lại thì giao cho platform.
- **Có điều kiện.** Platform chỉ có ích khi nền đã có: test, CI, môi trường dựng lại được, code nhất quán. Team nhỏ
  hoặc một người thì chưa đáng tự xây.

## 1. Về tốc độ và độ chủ động: local thắng

### Số đo của AIPF

Run OF-24 (2026-12-19, `open-font`, developer chạy Opus 5.5) mất 35 phút 57 giây từ lúc giao tới lúc chờ UAT. Chia
theo phần (số tròn, các bước có chồng lên nhau vài giây):

| Phần | Thời gian | Làm trên máy có phải chịu không |
|---|---|---|
| Developer agent viết code và tự kiểm | 16 phút 33 giây | Có, tương đương hoặc ngắn hơn vì có người lái |
| Chờ máy: dựng môi trường của run, build image staging, rollout staging | khoảng 11 phút | Không. Môi trường có sẵn trên máy, xem thử bằng bản chạy local |
| CI và reviewer agent | khoảng 5 phút | Có. CI vẫn chạy khi mở PR |
| PM agent (viết tiêu chí, nghiệm thu PR), tester agent, hàng đợi | khoảng 4 phút | Người tự làm, không thành thời gian chờ |

Gần một phần ba thời gian là chờ máy. Run OF-21 mất 44 phút 24 giây. Chi phí theo ước lượng của CLI là 2,48 USD
và 2,26 USD mỗi run (gói Claude là phí cố định, đây là giá quy đổi theo token).

Về độ chủ động: trên máy, engineer thấy agent đi lệch là sửa ngay. Trên platform, câu hỏi và câu trả lời đi qua
console hoặc Jira, và không ai nhìn từng bước. Run OF-17 (OpenCode qua OpenRouter) đi vòng 2 giờ 24 phút, tốn 8,61
USD, rồi mới bị dừng. PM watch được thêm vào sau lần đó.

### Các tổ chức khác nói cùng một điều

- Bài về **Ramp** ghi rằng một background agent chậm hơn agent trên máy thì sẽ không ai dùng. Vì vậy Ramp chụp
  snapshot môi trường 30 phút một lần để mỗi phiên khởi động trong vài giây. **Stripe** giữ sẵn một nhóm devbox đã làm nóng, sẵn
  sàng trong 10 giây. AIPF đang mất khoảng 3 phút cho bước này.
- **Microsoft .NET** (10 tháng dùng Copilot coding agent trên `dotnet/runtime`): việc "giao rồi quên" hợp với cloud
  agent, việc cần lập kế hoạch thì ở lại máy. Agent "khá kém khi thiết kế giải pháp". Tỉ lệ PR được merge là 67,9%,
  so với 87,1% của PR do người viết. Thay đổi 1 đến 50 dòng đạt 76 đến 80%, thay đổi 101 đến 500 dòng đạt 64%.
- **Stripe** vẫn để engineer lập kế hoạch và làm việc cùng agent tương tác (Claude, Cursor). Agent không người kèm
  chỉ dành cho "nhiều việc nhỏ".
- **METR** (thí nghiệm có đối chứng trên lập trình viên open source giàu kinh nghiệm): đầu 2025, dùng AI làm việc
  lâu hơn 19%. Bản cập nhật tháng 2 năm 2026 với mẫu mới cho khoảng tin cậy chứa số 0. METR cho rằng nay lập trình
  viên có lẽ được tăng tốc, nhưng gọi dữ liệu mới của mình là "tín hiệu không đáng tin". Nghĩa là ngay cả mức tăng
  tốc của cá nhân cũng chưa đo chắc được.

## 2. Ở tầm tổ chức, chỗ nghẽn đã chuyển khỏi việc viết code

| Nguồn | Điều đo được |
|---|---|
| Faros, báo cáo 2026 (22.000 lập trình viên, hơn 4.000 team; so giai đoạn dùng AI ít nhất với nhiều nhất trong từng tổ chức) | Số task mỗi người tăng 33,7%, epic tăng 66%. Thời gian PR nằm chờ review: trung vị tăng 441,5%. Bug mỗi người tăng 54%. Tỉ lệ sự cố trên PR tăng 242,7%. PR merge không qua review tăng 31,3% |
| Spotify, tháng 6 năm 2026 | "Nay chúng tôi có thêm 76% PR phải review". Giới hạn chuyển "từ viết code sang ra quyết định" |
| Runway, tháng 11 năm 2026 | Agent trên máy "tiết kiệm một giờ gõ phím nhưng để lại một buổi chiều dọn dẹp". Review thành chỗ nghẽn. Sửa xong chỗ nghẽn này thì nó chuyển sang công đoạn kế tiếp |
| Microsoft .NET, tháng 3 năm 2026 | Chín PR một người tạo từ điện thoại sinh ra 5 đến 9 giờ review. "Một người có phán đoán tốt và một cái điện thoại tạo PR nhanh hơn cả team review kịp" |
| OpenAI, tháng 2 năm 2026 | Team không viết tay dòng code nào: chỗ nghẽn thành "năng lực QA của con người" |
| DORA 2025 (gần 5.000 người trả lời) | AI khuếch đại cái tổ chức đang có, cả điểm mạnh lẫn điểm yếu. Throughput tăng nhưng độ ổn định vẫn giảm. Một trong bảy năng lực làm AI có ích là internal platform có chất lượng |

Ý nghĩa: phát cho mỗi engineer một agent nhanh hơn làm tăng lượng code, không tự làm tăng tốc độ giao hàng. Phần
việc tăng thêm rơi vào review, kiểm chứng và quyết định, là những việc của cả tổ chức, không của riêng ai. Số liệu
của Faros là của một hãng bán công cụ đo, và phương pháp không có nhóm đối chứng; nhưng nó khớp với điều các tổ chức
trên tự kể.

## 3. Platform đem lại gì mà agent trên máy không có

### 3.1 Cách làm việc

| Giá trị | Vì sao máy cá nhân không làm được | Ví dụ |
|---|---|---|
| **Làm việc không cần người kèm, nhiều việc cùng lúc** | Một người kèm được một, hai phiên. Máy ngủ là agent dừng | Stripe: sự chú ý của lập trình viên là "một trong những tài nguyên hạn chế nhất". Hơn 1.300 PR merge mỗi tuần do agent viết trọn, người chỉ review. Ramp: Claude Code trên máy chỉ chạy được một, hai phiên |
| **Người không có máy dev giao được việc** | Agent trên máy cần máy đã cài đặt và người biết dùng | Ramp: PM và designer gửi yêu cầu, không cần cài gì. AIPF: PO giao việc từ console |
| **Việc tự khởi động** từ ticket, lịch, sự kiện | Agent trên máy chỉ chạy khi có người mở | Checkout.com: ticket gắn nhãn, job theo lịch. Stripe: ticket về flaky test khởi động một agent |
| **Việc trên cả loạt repo** (nâng version, migration) | Không ai mở tay vài trăm repo | Spotify: một ý định trải ra nhiều repo, theo dõi tập trung. Migration tiết kiệm 60 đến 90% thời gian. Lần chuyển Java backend gần nhất mất ba ngày |
| **Môi trường chuẩn, lần nào cũng như nhau** | Mỗi máy một khác; agent không kiểm được việc mình nếu thiếu công cụ | Stripe: devbox của agent chính là devbox của engineer. Ramp: sandbox có đủ Postgres, Redis, Temporal, trình duyệt; agent tự chụp ảnh trước và sau |
| **An toàn nằm ở hạ tầng, không ở lời nhắc** | Trên laptop khó cách ly; credential của người nằm ngay đó | Stripe: mỗi việc một devbox, không vào production, không ra internet tuỳ ý, nên agent được chạy không hỏi quyền. "Quy tắc trong prompt chỉ là gợi ý" (Ona) |
| **Quy trình và cổng kiểm của tổ chức, viết bằng code** | Mỗi người một thói quen; không ai bảo đảm bước nào cũng chạy | Stripe: "blueprint" xen bước cố định (lint, push) với bước của agent, CI tối đa hai vòng. Runway: duyệt theo mức rủi ro. Checkout.com: luôn có người duyệt đứng tên |
| **Dấu vết và số đo theo từng việc** | Phiên trên máy không gắn với ticket, không ai tổng hợp | Runway đo được: chờ duyệt lần đầu giảm từ hơn hai giờ xuống khoảng năm phút; tỉ lệ revert 1/1000 với PR do AI duyệt, 1/200 với PR do người duyệt |
| **Tích luỹ ở tổ chức** | Prompt, quy tắc, công cụ hay nằm trên máy từng người | Stripe: một MCP server chung gần 500 tool. Ramp: hơn 200 agent khác dựng trên cùng platform. Sửa platform một chỗ, mọi team hưởng |

Các con số trong cột ví dụ do chính tổ chức đó công bố, không ai kiểm độc lập, và hầu như không bài nào nêu chi phí.

### 3.2 Lợi ích của việc tập trung một chỗ

Bốn dòng có dấu (*) là ưu điểm chủ dự án nêu ngày 2026-12-19. Các dòng còn lại cùng loại: thứ gì làm một lần ở
platform thì mọi team, mọi repo đều có.

**Kết nối**

| Ưu điểm | Căn cứ bên ngoài | AIPF hiện nay |
|---|---|---|
| (*) **Nối sẵn với hệ thống của tổ chức**: sổ việc (Jira), liên lạc (Slack), tri thức (Confluence), Git, giám sát. Nối một lần bằng tài khoản của tổ chức, mọi agent dùng; kết quả và quyết định ghi về đúng nơi tổ chức đang làm việc | Stripe: một MCP server chung gần 500 tool. Ramp: agent nối với Sentry, Datadog, LaunchDarkly, GitHub, Buildkite. Spotify: agent tra chủ sở hữu và tài liệu qua catalog. DORA: "dữ liệu nội bộ mà AI đọc được" là một trong bảy năng lực | Connector cho tracker (Jira), chat (Slack, webhook), docs (Confluence), SCM (GitHub, CodeCommit); knowledge base; quyết định ghi lên Jira |

**Bảo mật**

| Ưu điểm | Căn cứ bên ngoài | AIPF hiện nay |
|---|---|---|
| (*) **Code không xuống máy người**: không lộ khi mất máy, khi máy dính mã độc, khi người nghỉ việc; contractor và người không phải engineer làm việc được mà không cần bản sao code | Vụ Nx "s1ngularity" (tháng 8 năm 2025): gói npm độc chạy trên máy lập trình viên, gọi chính các AI CLI đã cài (Claude, Gemini, Q) ở chế độ bỏ hỏi quyền để lục tìm secret. Hơn một nghìn GitHub token còn hiệu lực bị lộ; hơn 5.500 repo riêng tư bị chuyển thành công khai | PO giao việc và nghiệm thu qua console, không cần checkout. Code chỉ ở GitHub và trong container của run |
| **Credential không nằm trên máy cá nhân; agent có danh tính riêng**, quyền hẹp, thu hồi một chỗ | Stripe: agent không vào production, không dùng dữ liệu người dùng thật | Token theo phạm vi; AIPF không giữ quyền production |
| **Một chỗ đặt chính sách dữ liệu**: dữ liệu nào tới model của hãng nào, lưu ở đâu, agent được ra mạng tới đâu | Stripe: không ra mạng tuỳ ý. Claude Code cloud: ba mức mạng cho mỗi môi trường | Danh sách engine được phép theo dự án; dữ liệu knowledge base ở lại Cloudflare. Chưa chặn mạng ra: container của session ra internet tự do |
| **Tách nhiệm vụ**: bên viết không phải bên duyệt; production tách riêng | Checkout.com: luôn có người duyệt đứng tên. Runway: migration, secret, auth luôn do chủ sở hữu duyệt | Reviewer khác developer; PM agent duyệt PR; PO làm UAT; token không có phạm vi production |

**Chi phí**

| Ưu điểm | Căn cứ bên ngoài | AIPF hiện nay |
|---|---|---|
| (*) **Quản lý chi phí tập trung**: một hoá đơn, chia theo dự án, theo việc, theo vai; đặt hạn mức; dừng việc bất thường; chọn model theo loại việc | Gartner (qua CIO, tháng 6 năm 2026): tới 2028 chi phí AI coding có thể bằng hoặc vượt lương tháng của một engineer; các hãng chưa có công cụ tối ưu chi phí hoàn chỉnh; khuyên đặt ngưỡng token, giám sát tự động, chuyển việc đơn giản sang model nhỏ | Chi phí theo run và theo vai; đổi model của một vai bằng một lệnh; PM watch dừng run vượt hạn mức chi phí hoặc thời gian của một run. Từ 2026-12-19: hạn mức theo tháng cho từng dự án (tới ngưỡng thì báo, tới trần thì không nhận run mới, sang tháng tự mở lại), và màn hình chính của console chung hiện chi phí tháng của các dự án. Chưa có hạn mức theo người hoặc theo team |
| **Dùng chung tài nguyên**: môi trường, image, cache build; không cần máy mạnh cho từng người; compute chỉ bật khi có việc | Stripe: nhóm devbox làm nóng sẵn. Ramp: snapshot dùng chung | Ba image chia theo nội dung, chỉ build phần đổi; container chỉ chạy khi có run |

**Vận hành cả tổ chức**

| Ưu điểm | Căn cứ bên ngoài | AIPF hiện nay |
|---|---|---|
| (*) **DevOps cho cả tổ chức**: vá lỗ hổng bảo mật, nâng dependency và framework, đổi cấu hình CI trên mọi repo cùng lúc | Spotify: bản vá Log4j tới các service được quản lý tập trung trong 9 giờ; 20% còn lại làm tay mất 8 ngày. Nâng framework mất 7 ngày thay vì 200 ngày. Với agent, migration tiết kiệm 60 đến 90% thời gian | Từ 2026-12-19: campaign ở console chung. Một yêu cầu tạo một work item và một run ở mỗi dự án được chọn (tối đa 20), chạy hai đợt, theo dõi và dừng ở một chỗ. Chưa thử trên việc thật. Đợt sau do người bấm, chưa tự chạy |
| **Việc nền không ai nhận**: flaky test, issue cũ, nợ kỹ thuật, tài liệu, bổ sung test | .NET: một phần năm số issue giao cho agent đã mở hơn hai năm. Stripe: việc nhỏ khi trực | Giao tay được. Từ 2026-12-19 đặt lịch được: tới giờ, nền tảng tạo work item và bắt đầu run. Chưa thử trên việc thật |
| **Phản ứng khi có sự cố**: cảnh báo hoặc ticket khởi động agent điều tra, đề xuất bản sửa | Stripe: ticket flaky test khởi động agent. Ramp: agent đọc telemetry | Chưa có |
| **Chuẩn chung đặt một chỗ**: quy tắc code, CI, tiêu chí "xong"; đổi chuẩn một lần cho mọi team | Spotify: "golden state" theo loại component, công cụ tự chấm điểm | Vai trò chung cho mọi dự án; quy tắc dự án nằm trong repo; chuẩn AI-ready repo (tài liệu 03) |

**Con người và tính liên tục**

| Ưu điểm | Căn cứ bên ngoài | AIPF hiện nay |
|---|---|---|
| **Người vào, người ra**: không cài máy; người mới và contractor giao việc được ngay; thu quyền một chỗ | Ramp: PM và designer gửi yêu cầu mà không phải cài gì trên máy | Tài khoản console và access token theo phạm vi |
| **Việc không đứt khi người vắng**: context nằm ở ticket và phiên đã lưu, người khác tiếp được | Ramp: mọi phiên đều công khai trong công ty, nhiều người cùng vào một phiên được | Quyết định trên Jira, phiên lưu trong store, giao làm tiếp một việc cũ được |
| **Chạy ngoài giờ, qua múi giờ**: giao cuối ngày, sáng có PR | Lập luận chung, không có số đo riêng | Có |

**Quản trị và cải tiến**

| Ưu điểm | Căn cứ bên ngoài | AIPF hiện nay |
|---|---|---|
| **Bức tranh chung cho người quản lý**: việc nào đang ở đâu, chờ ai, tốn bao nhiêu, trên mọi dự án | Spotify: theo dõi tiến độ thay đổi trên cả fleet | Console chung cho nhiều dự án, mục việc chờ người. Insights và chi phí vẫn xem theo từng dự án |
| **Đổi model, đổi harness một chỗ**; thử cái mới trên cùng một việc | Spotify: agent và model thay được trong CLI nội bộ | Có. Đã chạy Claude Code và OpenCode trên cùng ba việc (2026-11-02) |
| **Bài học thành quy tắc cho mọi lần sau** | OpenAI: cách sửa "gần như không bao giờ là bảo agent cố hơn", mà là thêm công cụ, quy tắc, phép kiểm vào repo | Quy tắc dự án trong repo; platform đã sửa theo từng run |
| **Bằng chứng cho audit tự sinh ra**: ai yêu cầu, ai duyệt, đổi gì, bằng quyền nào | Checkout.com: mọi PR qua test, quét bảo mật, người duyệt đứng tên | Audit trong store, dấu vết trên Jira và PR |
| **Đánh giá agent bằng dữ liệu**: trace từng phiên, tỉ lệ merge, revert | Spotify: trace và LLM chấm diff. Runway: tỉ lệ revert theo loại duyệt | Insights theo dự án: tỉ lệ thành công, xong ngay lần đầu, CI xanh lần đầu, làm lại và lý do, lead time, chi phí theo vai, model, engine. Chưa có judge chấm chất lượng |

Giới hạn của các ưu điểm này:

- **Code không xuống máy người chỉ đúng với người làm việc hoàn toàn qua platform.** Engineer vẫn làm song song trên
  máy thì code vẫn ở máy. Lợi ích rõ nhất là với PO, contractor và với credential của agent. Rủi ro không mất đi mà
  dồn về platform: sandbox phải được chặn mạng và cách ly cho đúng.
- **Kết nối thì agent trên máy cũng làm được** qua MCP. Khác biệt là nối một lần, bằng tài khoản của tổ chức, ai
  cũng có cùng một bộ.
- **Chi phí tập trung không có nghĩa là rẻ hơn.** Platform thêm tiền compute và tiền cho các vai không viết code.
  Lợi ích là biết tiền đi đâu và chặn được.
- **Vá cho cả tổ chức là một thay đổi triển khai nhiều lần.** Sai một chỗ là sai mọi repo, nên cần kỷ luật như một
  lần release: thử trên ít repo trước, CI đủ mạnh, quay lui được. Số liệu Log4j của Spotify là từ script cố định
  (2021), trước khi họ dùng agent.
- **Mỗi dòng "chưa có" ở cột AIPF là việc phải xây và nuôi.**

## 4. Một platform mẫu mực gồm những gì

Rút từ những platform tự xây ở trên. Cột cuối là hiện trạng AIPF; tên thành phần theo tài liệu 02.

| Thành phần | Platform mẫu làm thế nào | AIPF hiện nay |
|---|---|---|
| **Cửa nhận việc** (channels) | Slack là chính; thêm web, CLI, ticket, trình duyệt cho người không code. Giao diện cho xem agent đang quyết gì, làm gì | Console web (một chỗ cho nhiều dự án), CLI với access token, Jira. Chat chỉ để báo tin |
| **Trigger** | Ticket gắn nhãn, lịch, sự kiện trên PR, cảnh báo | Người giao (console, CLI) webhook từ Jira, GitHub, và lịch theo cron của từng dự án (từ 2026-12-19). Chưa có trigger từ cảnh báo |
| **Orchestration** | Luồng viết bằng code, xen bước cố định với bước agent; giới hạn số vòng sửa; trả việc về người khi quá vòng | Có: workflow với các cổng, số lần thử, PM watch dừng run bất thường |
| **Môi trường** (sandbox) | Mỗi việc một máy đầy đủ dịch vụ như máy engineer; làm nóng sẵn hoặc snapshot, sẵn sàng trong 5 đến 10 giây | Mỗi run một môi trường dùng chung cho mọi vai. Dựng lại mỗi run, khoảng 3 phút |
| **Harness** (agent CLI) | Thay được: Stripe dùng bản fork của goose, Ramp dùng OpenCode, Spotify dùng Claude Agent SDK | Thay được: Claude Code mặc định, OpenCode đã thử |
| **Context** | File quy tắc theo thư mục, dùng chung cho mọi agent; catalog nội bộ (chủ sở hữu, tài liệu) | Vai trò chung cho mọi dự án; quy tắc dự án nằm trong repo; knowledge base |
| **Tool gateway** | Một MCP server chung; mỗi agent chỉ nhận một phần nhỏ tool | Có: gateway và connector cho tracker, SCM, chat, docs |
| **Vòng tự kiểm** | Lint tại chỗ trong vài giây, rồi CI; agent chạy app, chụp ảnh, đọc telemetry, dùng môi trường preview | CI và staging thật. Vai nghiệm thu và tester chưa có đủ công cụ của dự án để tự chạy lại phép kiểm (thấy ở OF-24) |
| **Review và merge** | Agent review trong context mới; duyệt theo mức rủi ro; người duyệt phần rủi ro cao | Reviewer agent, PM agent duyệt theo tiêu chí chấp nhận, PO làm UAT. Chưa phân mức rủi ro |
| **Governance** | Danh tính và quyền hẹp; không production; chặn mạng ra; audit | Có: token theo phạm vi, không giữ quyền production, audit, tool đi qua gateway, Git đi qua proxy giữ token. Chưa chặn mạng ra |
| **Điều phối cả loạt repo** | Chọn repo đích, lên lịch, theo dõi tiến độ tập trung | Campaign (từ 2026-12-19): người giao chọn dự án, chia hai đợt, xem bảng tiến độ và chi phí, dừng tất cả. Chưa tự chọn repo theo điều kiện, chưa có màn hình duyệt chung cho các PR của một campaign |
| **Đo lường** | Tỉ lệ PR do agent, tỉ lệ merge, revert, thời gian chờ review, trace từng phiên | Insights theo dự án: tỉ lệ thành công, xong ngay lần đầu, làm lại và lý do, lead time, thời gian và chi phí theo vai, model, engine. Chưa gộp nhiều dự án |

Hai nhận xét khi đặt AIPF cạnh các platform này:

- **Hầu hết không dùng một dây chuyền nhiều vai** (PM, designer, developer, reviewer, tester). Mẫu chung là một
  coding agent, các bước cố định bằng code, và một lượt review độc lập. Runway là trường hợp gần AIPF nhất, có agent
  review, agent QA và agent điều phối. Dây chuyền nhiều vai của AIPF phục vụ yêu cầu "PO giao việc, cả team tự làm
  và ghi quyết định lên Jira"; nó đổi lấy thời gian và chi phí của các vai không viết code.
- **Tổ chức nào cũng đứng trên nền có sẵn.** Stripe đã có devbox và ba triệu test. Spotify đã có Backstage và các
  chuẩn "đầu tư từ nhiều năm trước", và ghi rằng agent làm "kém hơn đo được" ở codebase rời rạc. OpenAI: lúc đầu
  chậm không vì agent kém mà vì môi trường chưa đủ rõ. Platform không thay được nền này.

## 5. Team engineer dùng Claude Code hôm nay đã có gì

So sánh công bằng phải tính cả những gì Claude Code tự có ngoài phiên tương tác trên máy (tài liệu chính thức, xem
ngày 2026-12-19; nhiều phần còn là research preview hoặc theo gói):

- **Cloud session**: phiên chạy trên máy ảo của Anthropic, mở từ web, điện thoại hoặc `claude --cloud`, chạy tiếp
  khi đóng máy, mở PR. Cần GitHub. Môi trường có script cài đặt và mức mạng (không, giới hạn, đầy đủ).
- **Chạy theo lịch và sự kiện** (scheduled task, research preview): một prompt lưu sẵn chạy theo lịch (dày nhất là mỗi
  giờ một lần), theo sự kiện GitHub hoặc gọi qua API.
- **GitHub**: `@claude` trên issue và PR qua GitHub Action; Code Review tự động trên PR.
- **Song song trên một máy**: subagent, worktree, background task.
- **Quản trị** (gói Team, Enterprise): managed settings áp quy tắc quyền cho cả tổ chức, môi trường cloud dùng
  chung, bảng số liệu sử dụng. Audit log và SSO theo trang trợ giúp, chưa kiểm ở tài liệu gốc.
- **Remote Control**: lái phiên trên máy từ thiết bị khác.
- **Khối để tự xây**: `claude -p`, Claude Agent SDK, Claude Managed Agents.

Vậy "team engineer dùng Claude Code" không còn nghĩa là "chỉ trên laptop". Những gì tổ chức vẫn phải tự làm (đây là
suy luận của người viết, không phải tài liệu của hãng):

- một quy trình cố định với các cổng do tổ chức định;
- việc gắn với sổ việc của tổ chức qua từng môi trường (dev, staging, production);
- chi phí và kết quả ghi theo từng việc, không theo phiên hay theo người;
- bước deploy staging và nghiệm thu của tổ chức;
- một chỗ để người không phải engineer giao việc và theo dõi;
- quyền chọn harness và model của hãng khác.

Mã nguồn mở cũng đã có khung cho việc tự xây: Open SWE của LangChain (từ tháng 3 năm 2026 tự gọi là framework cho
coding agent nội bộ; nhận việc từ Slack, Linear, GitHub; sandbox chọn được), Open-Inspect (`background-agents`,
MIT, dựng theo thiết kế của Ramp trên Modal và Cloudflare Workers), OpenHands. Tức là nhận xét "sản phẩm kiểu này
rất nhiều" đúng: phần hạ tầng đã thành hàng phổ thông.

## 6. So sánh trực tiếp

| Tiêu chí | Engineer + Claude Code trên máy | Claude Code bản cloud, mua sẵn | Platform riêng (như AIPF) |
|---|---|---|---|
| Một việc nhỏ, có người ngồi làm | Nhanh nhất | Chậm hơn: chờ môi trường | Chậm nhất: thêm các vai và cổng (36 phút ở OF-24) |
| Lái giữa chừng | Tức thì | Được, qua web | Qua câu hỏi, câu trả lời; có độ trễ |
| Việc cần thiết kế, phán đoán | Hợp nhất | Kém hơn | Kém hơn |
| Số việc chạy cùng lúc mỗi người | Một, hai | Nhiều | Nhiều |
| Ai giao được việc | Engineer | Người có tài khoản và biết repo | Bất kỳ ai được cấp quyền, kể cả PO |
| Việc tự khởi động | Không | Lịch, sự kiện GitHub, API | Theo thiết kế của tổ chức |
| Môi trường | Máy từng người | Máy ảo theo script cài đặt | Image của dự án, giống nhau mọi run |
| Credential | Trên máy người dùng | Do hãng giữ, theo môi trường | Do platform giữ, quyền theo vai |
| Quy trình, cổng kiểm | Tuỳ người | Tổ chức tự ghép từ các phần | Cố định bằng code |
| Dấu vết theo việc | Không | Theo phiên | Theo ticket, qua từng môi trường |
| Số đo | Theo người | Theo người, theo phiên | Theo việc, theo vai |
| Kết nối Jira, Slack, Confluence | Mỗi người tự cấu hình | Connector theo người hoặc theo môi trường | Nối một lần cho mọi agent |
| Bản sao code trên máy người | Có | Không | Không |
| Quản lý chi phí | Theo ghế | Theo người và theo tổ chức | Theo dự án, việc, vai; hạn mức do tổ chức đặt |
| Vá lỗi, nâng cấp cho mọi repo | Từng người, từng repo | Tự ghép bằng scheduled task hoặc GitHub Action | Một ý định trải ra mọi repo, theo dõi một chỗ |
| Công xây và nuôi | Không | Cấu hình | Lớn. Ramp có một team khoảng 5,5 người cho platform của họ |
| Phụ thuộc một hãng | Có | Có | Thay harness và model được |

Bảng này là nhận định của người viết từ các nguồn ở mục 8. Chỉ con số của OF-24 là số đo.

## 7. Khi nào đáng, khi nào chưa

**Đáng xây hoặc dùng platform khi:**

- có nhiều việc nhỏ, rõ, lặp lại, đang nằm chờ vì không ai rảnh (ở .NET, một phần năm số issue giao cho agent đã
  mở hơn hai năm);
- có nhiều repo cần cùng một thay đổi;
- có người không phải engineer cần giao việc và nhận kết quả;
- tổ chức phải chứng minh ai làm gì, bằng quyền nào, tốn bao nhiêu;
- review đã thành chỗ nghẽn, cần một nơi đặt vòng tự kiểm và duyệt theo rủi ro;
- có contractor hoặc yêu cầu bảo mật không cho code nằm trên máy cá nhân;
- chi phí AI đã đủ lớn để phải chia theo dự án và đặt hạn mức.

**Chưa đáng khi:**

- team nhỏ hoặc một người: Claude Code trên máy cộng cloud session là đủ;
- repo chưa có test, CI và môi trường dựng lại được: agent không tự kiểm được việc mình, platform chỉ sinh thêm PR
  phải review;
- việc chủ yếu là thiết kế, khám phá, kiến trúc;
- chưa có ai nuôi platform.

**Với chính AIPF**, những khoảng cách lớn nhất so với mẫu, theo thứ tự ảnh hưởng tới câu hỏi "có ai muốn dùng
không": thời gian dựng môi trường (3 phút so với 5 đến 10 giây); vai nghiệm thu và tester chưa tự chạy được phép
kiểm trong môi trường của dự án; container của session ra internet tự do. Hai khoảng cách còn lại của bản đầu
(việc tự khởi động theo lịch, việc trên nhiều repo) đã có tính năng từ 2026-12-19 (mục 7.1), nhưng chưa được thử
trên việc thật.

### 7.1 Các thế mạnh chọn để bổ sung

Chọn từ mục 3 theo ba tiêu chí: căn cứ bên ngoài rõ, AIPF chưa có, và phần nền đã có sẵn nên phần phải làm nhỏ.
Cột "Cỡ" là ước lượng của người viết (S: vài ngày, M: một đến hai tuần, L: hơn thế), chưa có thiết kế chi tiết.

| Thứ tự | Thế mạnh | Vì sao đáng | Đã có sẵn | Phải làm | Cỡ |
|---|---|---|---|---|---|
| 1 | **Chặn mạng ra của session** | Thiếu nó thì "code không xuống máy người" chưa phải là lợi thế bảo mật: một chỉ dẫn giấu trong trang web, dependency hay work item có thể khiến agent gửi code và token đăng nhập ra ngoài. Stripe không cho ra mạng tuỳ ý | Các host nội bộ (control, Git, tool, staging) đã đi qua Worker; staging không có internet; thư viện container có sẵn danh sách host được phép | Danh sách host theo dự án (API của model, kho package, host dự án khai báo); ghi lại cuộc gọi bị chặn; mở rộng cho một run khi người có quyền cho phép | S đến M |
| 2 | **Hạn mức chi phí theo dự án, số gộp nhiều dự án** | Chi phí là lý do tổ chức cần một chỗ quản lý. Gartner: các hãng chưa có công cụ này | Chi phí theo session, hạn mức theo run (PM watch), Insights theo dự án | Hạn mức theo dự án theo tháng: tới ngưỡng thì báo, tới trần thì không nhận run mới; console chung hiện tổng của mọi dự án | S đến M |
| 3 | **Việc tự khởi động theo lịch** | Trả lời đúng điểm yếu "chưa chủ động", và mở ra việc nền không ai nhận (nâng dependency, flaky test, dọn nợ). Checkout.com, Stripe | Cron mỗi phút, khởi động bằng nhãn trên ticket, console và CLI | Lịch theo dự án (khi nào, mẫu việc); mỗi lần chạy tạo work item và run; giới hạn số run đang mở của một lịch; quản lý trên console | M |
| 4 | **Một việc trải ra nhiều repo** | Đây là thế mạnh tổ chức rõ nhất: vá lỗ hổng, nâng framework cho mọi repo. Spotify: 9 giờ so với 8 ngày | Console chung biết mọi dự án; CLI giao việc được cho từng dự án | Một ý định sinh một work item ở mỗi dự án được chọn; chạy theo đợt (một repo trước, rồi phần còn lại); bảng tiến độ; dừng tất cả. Nên làm sau 1 và 2 | M đến L |

**Tình trạng cuối ngày 2026-12-19.** Chủ dự án chọn làm mục 2, 3 và 4. Cả ba đã ở trên `main` của sản phẩm và đã
deploy. Toàn bộ danh sách, kể cả các mục chưa chọn bên dưới, nằm trong backlog của sản phẩm
(`docs/organisation-backlog.md` của aipf-sdlc, mã O1 đến O6).

| Thứ tự | Tình trạng | Đã xây | Chưa làm |
|---|---|---|---|
| 1 | Trong backlog (O1), chưa làm | Không có gì | Toàn bộ. Container của session vẫn ra internet tự do, nên rủi ro nêu ở cột "Vì sao đáng" còn nguyên |
| 2 | Đã xây, đã deploy | Hạn mức theo tháng cho từng dự án, đặt từ console (admin) hoặc công cụ deploy. Tới ngưỡng thì báo một lần, tới trần thì mọi cửa giao việc đều từ chối, run đang chạy vẫn chạy tiếp, sang tháng tự mở lại. Màn hình chính của console chung hiện chi phí tháng của các dự án | Hạn mức theo người hoặc theo team; xuất báo cáo chi phí |
| 3 | Đã xây, đã deploy | Lịch theo dự án: cron và múi giờ, mẫu work item, số run mở tối đa. Bỏ qua lần chạy khi nền tảng tạm dừng, khi vượt hạn mức, hoặc khi lịch đã đủ run mở. Quản lý trên console và CLI. Tối đa 20 lịch một dự án, dày nhất mỗi giờ một lần, luôn chạy bằng Claude Code | File đính kèm trong mẫu; chọn engine hoặc model cho từng lịch; lịch chung cho nhiều dự án |
| 4 | Đã xây, đã deploy | Campaign ở console chung: một yêu cầu, tối đa 20 dự án, hai đợt (thử ở vài dự án trước), bảng tiến độ và chi phí, dừng tất cả. Mỗi dự án nhận work item và run riêng dưới tên người giao. Quản lý trên console và CLI | Đợt sau tự chạy khi đợt trước đạt; campaign dùng chung cho nhiều người; file đính kèm; màn hình duyệt chung cho các PR. Mục 4 được làm trước mục 1, ngược với khuyến nghị ở bảng trên |

Số đo đầu tiên từ mục 2: chi phí tháng 12 năm 2026 của dự án open-font là $34.77 trên 9 run, tính theo giá niêm
yết (phần chạy bằng Claude Code nằm trong phí thuê bao cố định). Chưa dự án nào đặt hạn mức. Chưa có lịch hay
campaign nào được tạo trên hệ thống thật; ba tính năng mới được kiểm bằng test trên CI và các lời gọi chỉ đọc.

Chưa chọn lúc này:

- **Giao việc từ Slack**: là cửa chính ở Stripe và Ramp, nhưng chỉ có giá trị khi có nhiều người giao việc.
- **Cảnh báo khởi động agent**: cần hệ thống giám sát của tổ chức; làm được rẻ sau khi có mục 3.
- **Duyệt theo mức rủi ro** (migration, secret, auth luôn tới người): cần người đọc code đứng tên duyệt.
- **Judge chấm chất lượng, trace**: Insights hiện đủ cho số run hiện nay.
- **Môi trường sẵn trong vài giây**: đáng giá nhất cho tốc độ, nhưng là việc lớn và phụ thuộc giới hạn của
  Cloudflare Containers; đã có backlog riêng.

## 8. Nguồn

Xem ngày 2026-12-19. "Tự công bố": số do chính tổ chức đưa ra, không ai kiểm độc lập. "Hãng": nguồn bán sản phẩm
liên quan.

**Tổ chức tự xây platform (tự công bố)**

- Stripe, "Minions: Stripe's one-shot, end-to-end coding agents", phần 1 (2026-02-09) và phần 2 (2026-02-19):
  <https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents>,
  <https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2>
- Ramp Inspect: The Pragmatic Engineer, "Why Ramp built Inspect" (2026-08-25, chỉ đọc được phần không trả phí):
  <https://newsletter.pragmaticengineer.com/p/why-ramp-built-inspect>; Modal (hãng, 2026-02-19):
  <https://modal.com/blog/how-ramp-built-a-full-context-background-coding-agent-on-modal>. Hai nguồn lệch nhau về tỉ
  lệ PR đầu năm 2026 (khoảng 60% và "hơn một nửa"), nên tài liệu này không dùng con số đó.
- Spotify, "1,500+ PRs Later: Spotify's Journey with Our Background Coding Agent" (2025-11-06):
  <https://engineering.atspotify.com/2025/11/spotifys-background-coding-agent-part-1>; "Coding Is No Longer the
  Constraint" (2026-06-03):
  <https://engineering.atspotify.com/2026/6/code-with-claude-coding-is-no-longer-the-constraint>
- Runway, "Building a Software Factory" (2026-11-20):
  <https://runway.com/news/engineering/building-a-software-factory>
- Checkout.com, "How Agent HAL has become a core part of how Checkout.com ships software" (2026-06-17):
  <https://www.checkout.com/blog/how-agent-hal-ships-software-checkout-com>
- Microsoft .NET, "Ten Months with Copilot Coding Agent in dotnet/runtime" (2026-03-23):
  <https://devblogs.microsoft.com/dotnet/ten-months-with-cca-in-dotnet-runtime/>
- OpenAI, "Harness engineering: leveraging Codex in an agent-first world" (2026-02-11):
  <https://openai.com/index/harness-engineering/>. Bài tự ghi rằng không nên coi cách làm này đúng cho mọi nơi.

**Nghiên cứu đo hiệu quả**

- METR, "We are Changing our Developer Productivity Experiment Design" (2026-02-24, độc lập):
  <https://metr.org/blog/2026-02-24-uplift-update/>
- DORA, "State of AI-assisted Software Development" 2025 và AI Capabilities Model (cập nhật 2025-11-25):
  <https://dora.dev/ai/capabilities-model/>, <https://dora.dev/capabilities/>
- Faros, "The AI Engineering Report 2026: The Acceleration Whiplash" (2026-04-12, hãng):
  <https://www.faros.ai/blog/ai-acceleration-whiplash-takeaways>

**Vận hành, bảo mật, chi phí**

- Google Cloud, "Spotify keeps engineers and code in tune with fleet management" (2023-10-10):
  <https://cloud.google.com/blog/products/devops-sre/how-spotify-implemented-fleet-management>
- Wiz, "s1ngularity: supply chain attack leaks secrets on GitHub" (2025-08-27, hãng bảo mật):
  <https://www.wiz.io/blog/s1ngularity-supply-chain-attack>
- CIO, "AI coding token costs are on track to rival human payroll" (2026-06-24, thuật lại dự báo của Gartner; chưa
  đọc bản gốc của Gartner): <https://www.cio.com/article/4189149/ai-coding-token-costs-are-on-track-to-rival-human-payroll.html>

**Thành phần của platform (hãng)**

- Ona: <https://background-agents.com/>
- Upstash, "How background coding agents keep working" (2026-08-07):
  <https://upstash.com/blog/how-background-coding-agents-keep-working>

**Claude Code (tài liệu chính thức)**

- <https://code.claude.com/docs/en/claude-code-on-the-web>, <https://code.claude.com/docs/en/cloud-environments>,
  <https://code.claude.com/docs/en/routines>, <https://code.claude.com/docs/en/github-actions>,
  <https://code.claude.com/docs/en/code-review-setup>, <https://code.claude.com/docs/en/server-managed-settings>,
  <https://code.claude.com/docs/en/analytics>, <https://code.claude.com/docs/en/remote-control>,
  <https://platform.claude.com/docs/en/managed-agents/overview>

**Mã nguồn mở**

- Open SWE: <https://github.com/langchain-ai/open-swe>,
  <https://blog.langchain.com/open-swe-an-open-source-framework-for-internal-coding-agents>
- Open-Inspect: <https://github.com/ColeMurray/background-agents>

**Số đo của AIPF**: tài liệu 09, mục 3 (các run OF-17, OF-21, OF-24).
