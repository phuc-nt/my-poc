# AIPF: hai dự án thật chạy trọn trên cloud (kiến trúc và vận hành)

Trạng thái ngày 2026-11-24: **hai deployment AIPF đã lên Cloudflare; run đầu tiên (OF-1, `open-font`) đã xong**
(mục 3). Từ cuối ngày, mỗi môi trường có nhánh git và issue Jira riêng, và run chỉ kết thúc khi chủ dự án chấp
nhận bản staging (UAT). Chưa có lần deploy production nào qua luồng mới.

Cập nhật ngày 2026-12-17: trên `aipf-of`, **PM agent tự định nghĩa tiêu chí chấp nhận (AC) và tự duyệt PR**
(`PR_APPROVAL=pm`), và mọi agent nhận bộ tài liệu vận hành có sẵn của repo. Đã kiểm bằng run thật thứ hai của OF-1
(mục 3). Run đó dừng ở bước deploy staging; lỗi đã sửa và deploy lại, **chưa kiểm bằng run mới**. Tester, operator
và UAT với nhánh `staging` vẫn chưa chạy thật lần nào.

Cập nhật cuối ngày 2026-12-17: run thứ ba (OF-5) đã đi hết tới UAT. Sau đó **cả hai dự án được mở từ một console
chung** (`aipf-console`), flow bỏ operator agent, designer chỉ chạy khi PM agent yêu cầu, và môi trường được chuẩn bị
một lần cho mỗi run (mục 3, hai phần cuối). Các thay đổi này đã deploy, **chưa có run thật nào kiểm lại**.

Cập nhật ngày 2026-12-19: run đầu tiên trên OpenCode qua OpenRouter (OF-17) chạy 2 giờ 24 phút, tốn 8,61 USD, không
lên được staging và chủ dự án cho dừng. Sau đó platform có **PM watch**: cứ 5 phút kiểm các run đang chạy, thấy bất
thường thì dừng run, báo cáo trên Jira và chờ chủ dự án quyết (mục 3, hai phần cuối). Đã deploy, **chưa có run thật nào
kiểm lại**.

## 1. Mục tiêu

Hai repo `on-thi-lai-xe` và `open-font` làm được mọi việc trên cloud, không cần máy cá nhân: giao việc, code,
kiểm, staging, production. Mỗi việc là một issue Jira.

## 2. Kiến trúc

Mỗi repo có **một deployment AIPF riêng** trên tài khoản Cloudflare của chủ dự án (một Worker, một console, một
staging), vì một deployment chỉ gắn với một repo. Agent là Claude Code trên gói Claude.

| Repo | Deployment (`APP`) | Thư mục thiết lập (`AIPF_ENV`) | Project Jira |
|---|---|---|---|
| `on-thi-lai-xe` | `aipf-otlx` | `environments/on-thi-lai-xe` | `on-thi-lai-xe`, mã `OTLX` |
| `open-font` | `aipf-of` | `environments/open-font` | `open-font`, mã `OF` |

| Thành phần | Vai trò |
|---|---|
| Console của AIPF (web) | Giao việc: bắt đầu một run từ mã issue Jira, hoặc viết một việc mới ngay trên form (AIPF tạo issue). Duyệt, trả lời agent, xem phiên và chi phí, bấm deploy production |
| Cloud session của Claude Code | Giao việc kiểu trò chuyện, ở claude.ai/code, nằm ngoài AIPF (mục 5) |
| Jira | Sổ việc. Project mang đúng tên repo |
| GitHub | Code. Agent chỉ push nhánh `agent/…`; AIPF merge vào `staging` sau khi người duyệt, và đưa `staging` lên `main` chỉ khi deploy production |
| GitHub Actions (`deploy.yml` của repo) | Deploy production. Chỉ nó giữ token Cloudflare (GitHub secret của repo) |
| Container của AIPF | Một image cho mọi vai: phiên agent, builder (CI), staging |
| `.aipf/environment.yaml` trong repo | Cách cài, kiểm, dựng và chạy repo. AIPF chỉ đọc file này |

Luồng một việc: issue Jira → PM → Designer → Developer → CI → **người duyệt** (PR và các file agent để lại) →
merge vào `staging` → deploy staging → Tester → Operator → **chủ dự án UAT trên staging** (approve, fix hoặc
revert) → xong → **admin bấm "Deploy to production"** trên trang của run: AIPF đưa `staging` lên `main` rồi chạy
workflow production.

Bước của issue Jira theo run: "In Progress" lúc chạy, "Under Review" lúc chờ duyệt, "Approved" sau merge, "Done"
lúc xong. AIPF đọc tên bước từ `JIRA_STATUSES` trong `secrets.env`.

Issue theo môi trường (`ENV_ITEMS=on`): mỗi issue gốc có ba issue con `[Dev] KEY: tóm tắt`, `[Staging] KEY: …`,
`[Production] KEY: …`, gắn nhãn `aipf-env`, `aipf-env-dev` (hay `-staging`, `-production`) và `aipf-item-KEY`.
Lọc một việc: `labels = aipf-item-OF-1`; lọc một môi trường: `labels = aipf-env-staging`.

### Nhánh theo môi trường

| Nhánh | Môi trường | Ai ghi |
|---|---|---|
| `agent/KEY` | Dev | Agent Developer |
| `staging` (`STAGING_BRANCH=staging`) | Staging | AIPF merge PR đã duyệt vào đây; AIPF tạo nhánh từ `main` nếu chưa có |
| `main` | Production | Chỉ AIPF, lúc deploy production: fast-forward `main` lên commit đã UAT. Nếu `main` có commit không nằm trên `staging`, AIPF từ chối và báo |

### UAT

Sau Tester và Operator, run chờ chủ dự án tối đa 3 ngày. Trang của run có: link staging (có chữ ký, hạn 12 giờ,
qua Worker `<app>-uat`), hướng dẫn test do agent viết (kiểm cái gì, làm sao), và các file agent để lại trên
staging. Ba lựa chọn: **approve** (run xong), **fix** (lời nhận xét thành một lượt làm lại, rồi qua lại CI,
staging và UAT), **revert** (gỡ thay đổi khỏi `staging`). Hết hạn mà không chọn: run sang "needs a person".
Tắt UAT cho một deployment: `AIPF_UAT=off`.

### Ba môi trường

| | Dev | Staging | Production |
|---|---|---|---|
| Chạy ở | Container phiên agent, mỗi việc một cái | Một container cho mỗi repo | Worker thật trên Cloudflare |
| Code | Nhánh `agent/…`, đang viết, chưa duyệt | Nhánh `staging`: các PR đã duyệt, một release ở một commit | `main`: commit đã UAT trên staging |
| Ai dùng | Agent Developer | Agent Tester và chủ dự án | Người dùng thật |
| Dữ liệu | D1 local, mất khi hết phiên | D1 local, trống lại sau mỗi release | D1 thật |
| Mạng | Có internet | Không có internet | Tên miền thật |

Dev trả lời "việc này xong chưa". Staging trả lời "gộp các việc đã merge lại, app còn chạy đúng không": nó bắt
lỗi khi gộp và lỗi khi phát hành (build từ bản sạch, migration từ đầu, app tự lên và trả `GET /health`).

Staging là `wrangler dev` trong container, **một bản giả lập Worker**. Nó không kiểm được D1 thật, tên miền,
cron, rate limit và secret (`ADMIN_PASSWORD`). Lỗi thuộc nhóm đó chỉ lộ ra ở production.

### Production

- Workflow `.github/workflows/deploy.yml` của từng repo: lấy một commit của `main`, chạy migration D1, rồi
  `wrangler deploy`. Chạy bằng tay (Actions > "Deploy to production" > Run workflow) hoặc do AIPF kích hoạt.
- AIPF kích hoạt khi một admin bấm "Deploy to production" trên trang của một run đã xong (thiết lập
  `PRODUCTION_WORKFLOW=deploy.yml`). Nó fast-forward `main` lên commit mà run được chấp nhận trên staging, rồi
  gửi commit đó cho workflow. AIPF **không giữ token Cloudflare**; reconciler theo dõi lần chạy của workflow và
  ghi kết quả vào run và issue `[Production]`.
- GitHub secret của repo: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, và `D1_DATABASE_ID` ở `on-thi-lai-xe`.
  Chủ dự án đã đặt ngày 2026-11-24.

## 3. Đã làm và đã đo

| Quyết định | Kết quả |
|---|---|
| 1. Production | Workflow `deploy.yml` ở hai repo, secret đã đặt, nút trên console đã có. Chưa chạy lần nào |
| 2. Remote Control | Cloud session của Anthropic (mục 5); chủ dự án cần cài Claude GitHub App |
| 3. Hai deployment | Đã lên: `aipf-otlx`, `aipf-of` |
| 4. Commit và push | Đã làm ở hai repo ứng dụng và repo sản phẩm |
| 5. `AGENTS.md` của `on-thi-lai-xe` | Đã vào git |
| 6. Công cụ chụp ảnh của `open-font` | Chạy được trên AIPF: repo khai gói Debian của Chromium trong `system.packages`, image cài lúc dựng; Playwright và Chromium do `.aipf/setup.sh` cài |
| 7. Bước Jira | AIPF đọc tên bước từ thiết lập |
| 8. Bộ `cloud/` (Docker sandbox) | Đã bỏ khỏi hai repo |

Đo ở máy ngày 2026-11-24 (image amd64, giả lập trên arm64; staging supervisor thật của AIPF, không có mạng):

| | `on-thi-lai-xe` | `open-font` |
|---|---|---|
| Bước cài đặt lúc dựng image | 25 giây | 127 giây (có Chromium) |
| Deploy lên staging | 27 giây | khoảng 79 giây |
| App trên staging | `/api/health` 200, đăng ký và đăng nhập ghi được D1 | trang chính, file font và `/tai/<họ>.zip` trả 200 |
| Cỡ image | 2,06 GB | khoảng 3,55 GB |

Công cụ của `open-font` trong container: `xem` 4,8 giây, `specimen --png` 4,6 giây, `mxh` 6,4 giây,
`gallery --kiem` 34 giây, `site` 66 giây.

Cỡ image so với đĩa của container trên Cloudflare: class nhỏ nhất AIPF dùng là `standard-1` (đĩa 8 GB), nên cả
hai image đều vừa.

### Run đầu tiên: OF-1 trên `aipf-of` (2026-11-24, 07:51 đến 08:38 UTC)

Việc: họ nháp "Cổ Văn" mô phỏng chữ tựa "Cổ Văn Học Sử". Kết quả: **xong** sau khoảng 47 phút, ở lượt (attempt)
thứ 3. PR 1 đã merge vào `main` (trước khi có nhánh `staging`); chưa deploy production.

| Phiên | Model | Thời gian agent | Kết quả | Chi phí ước tính |
|---|---|---|---|---|
| pm #1 | Sonnet 5.5 | 20 s | xong | $0,16 |
| pm #2 | Sonnet 5.5 | 3 s | lỗi 403, 0 tool call | $0 |
| designer #1 | Opus 5.5 | 90 s | `ready` | $0,52 |
| developer #1 | Sonnet 5.5 | 630 s, 81 turn | hết max turns, không có PR | $2,20 |
| developer #2 | Sonnet 5.5 | 2 s | lỗi 403 | $0 |
| developer #3 | Sonnet 5.5 | 334 s, 56 turn | mở PR | $1,32 |
| reviewer #3 | Sonnet 5.5 | 2 s | lỗi 403, bước review bị bỏ qua | $0 |
| tester #3 | Sonnet 5.5 | 33 s | `pass`, chỉ kiểm tiêu chí AC5 | $0,21 |
| operator #3 | Sonnet 5.5 | 5 s | lỗi 403 | $0 |

- Model: khoảng $4,42 theo giá niêm yết, không tính tiền thật (gói Claude trả cố định). Developer chiếm $3,53.
- Cloudflare của `aipf-of` từ 2026-11-01 đến 2026-11-24: $0,142 theo giá niêm yết, nằm trong hạn mức của gói
  Workers Paid ($5 mỗi tháng cho cả tài khoản). Container chiếm $0,12 (15,1 vCPU-phút).
- **Lỗi 403 "Request not allowed"** ở 4 trên 9 phiên, ngay lúc gọi model, không do agent. Nguyên nhân có khả năng
  nhất: container được đặt ở một vùng mà API của Anthropic không nhận. Đã sửa: phiên agent chỉ chạy ở Bắc Mỹ
  (`constraints.regions` `WNAM`, `ENAM`), có từ lần deploy cuối ngày 2026-11-24. **Chưa kiểm bằng một run.**
- Điểm yếu thấy được: developer #1 hết max turns; reviewer bị bỏ qua vì lỗi 403, nên code vào `main` không qua
  review của agent (vẫn qua người duyệt); tester chỉ kiểm một tiêu chí.

### Run thứ hai: OF-1 trên `aipf-of` (2026-12-16, 16:56 đến 18:03 UTC)

Cùng việc "Cổ Văn", chạy lại sau khi reset, bản sản phẩm `38f05b1`, Claude Code theo gói Claude, Sonnet 5.5.
Kết quả: PM agent ghi 7 AC lên OF-1, duyệt PR 2 theo 7 AC đó, nền tảng merge PR 2 vào `staging` lúc 17:53.
Sau đó run **dừng và chuyển cho người (escalated)** ở bước deploy staging lúc 18:03.

| Phiên | Thời gian agent | Kết quả | Chi phí ước tính |
|---|---|---|---|
| pm #1 | 29 s | ghi 7 AC | $0,17 |
| designer #1 | 34 s | `ready` | $0,13 |
| developer #1 | 333 s | hỏi người (chọn cách làm mẫu chữ) | $0,43 |
| developer #2 | 1305 s, 63 turn | mở PR 2 | $4,78 |
| reviewer #2 | 210 s | `approve` | $0,17 |
| developer #3 | 292 s | sửa theo yêu cầu, đẩy lại PR 2 | $0,14 |
| reviewer #3 | 487 s | `approve` | $0,13 |
| pm #2 | 30 s | `approve` theo 7 AC | $0,15 |

- Model: khoảng $6,10 theo giá niêm yết, không tính tiền thật. Developer chiếm $5,36.
- Bước nền tảng: CI 490 s, dựng image 63 s, deploy 609 s (thất bại).
- Cloudflare của `aipf-of` từ 2026-12-01 đến 2026-12-16: $0,136 theo giá niêm yết (container $0,115), nằm trong
  hạn mức của gói Workers Paid.
- Không phiên nào gặp lỗi 403: giới hạn vùng Bắc Mỹ của run đầu đã được kiểm qua 8 phiên.
- **Vì sao deploy thất bại:** builder chỉ chờ 10 phút tính từ lần gọi đầu. Staging đang ngủ nên phải dựng lại bản
  cũ trước (3 phút 14 giây, trong lúc đó từ chối deploy mới), rồi tải bản mới (232 MB) và chạy lệnh release
  (`./font site`) hết 6 phút 31 giây. Builder bỏ cuộc ở giây 603, sớm hơn một giây, và báo "staging giữ bản cũ".
  **Thực tế staging đã chạy bản mới `d1a9cd60e539`.**
- **Vì sao một lỗi mà dừng cả run:** bản Cloudflare chỉ cho 3 vòng developer (`MAX_ROUNDS`; AWS cho 8). Câu trả
  lời của người và một yêu cầu sửa đã dùng hết 2 vòng.
- **Đã sửa trong sản phẩm (`75a8f8d`, deploy lên `aipf-of` ngày 2026-12-17, CI 585 test):** builder chờ staging nhận
  deploy tối đa 20 phút, rồi chờ deploy tối đa 25 phút; khi hết giờ chỉ nói điều đã biết, không nói "staging giữ
  bản cũ"; Cloudflare cho 8 vòng; câu báo khi hết lượt nói đúng là PR đã merge; ticket `[Dev]` chỉ nhận ghi chú
  merge một lần (trước đó ghi hai lần). Kèm `ffd3fd9`: chạy lại một việc thì dùng tiếp ticket môi trường còn mở,
  không tạo ticket mới.
- **Chưa thấy trên run thật:** tester, operator, UAT; và các bản sửa của `75a8f8d`.
- Lần thử đầu cùng ngày dừng ở phiên PM không có heartbeat (designer 46 s, $0,17). Chưa chứng minh được nguyên nhân.
- PM agent và reviewer không chạy lại được `./font compare` (ảnh `ref/` không có trên cloud), nên hai điểm so sánh
  developer báo (0,606 và 0,819) chưa ai kiểm.

### Run thứ ba: OF-5 trên `aipf-of` (2026-12-17, 04:12 đến 05:39 UTC)

Việc đầu tiên được giao đúng kiểu product owner: chủ dự án gõ yêu cầu thô và đính kèm ảnh ngay trên console
(bản sản phẩm `fc1f770`), AIPF tạo OF-5, PM agent viết lại thành story có AC. Claude Code theo gói Claude, Sonnet 5.5.
Kết quả: run **xong (`done`)** sau khoảng 87 phút, đi hết mọi vai trò và UAT. Đây là lần đầu tester, operator và
UAT chạy trên một run thật có nhánh `staging`.

| Phiên | Thời gian (trong đó chuẩn bị môi trường) | Kết quả | Chi phí ước tính |
|---|---|---|---|
| pm #1 | 39 s | viết story và AC | $0,20 |
| designer #1 | 35 s | `ready` | $0,13 |
| developer #1 | 469 s (177 s) | mở PR 3 | $1,35 |
| reviewer #1 | 454 s (417 s) | `approve` | $0,17 |
| pm #2 (nghiệm thu) | 33 s | `escalate` | $0,14 |
| tester #1 | 50 s | `pass` | $0,19 |
| operator #1 | 40 s | `healthy` | $0,25 |
| developer #2 | 206 s (182 s) | hỏi người | $0,11 |
| developer #3 | 447 s (175 s) | mở PR 4 | $0,52 |
| reviewer #3 | 936 s (472 s) | `approve` | $0,34 |
| pm #3 (nghiệm thu) | 37 s | `approve` | $0,16 |
| tester #3 | 57 s | `pass` | $0,25 |
| operator #3 | 34 s | `healthy` | $0,14 |

- Model: 13 phiên, khoảng $3,94 theo giá niêm yết, không tính tiền thật. Các phiên chạy tổng cộng 2837 s, trong đó
  **1423 s (50%) là chuẩn bị môi trường** của developer và reviewer (175 đến 472 s mỗi phiên).
- Run có 3 lượt developer, 2 vòng, 2 PR (PR 3 rồi PR 4), ticket `[Dev]` OF-6 và `[Staging]` OF-7, hai lần chủ dự án
  yêu cầu sửa ở bước UAT. Chủ dự án chấp nhận UAT ở vòng hai.
- **Vì sao phải làm hai vòng:** PM agent ghi "không đưa lên trang web" vào phần ngoài phạm vi, nên sau vòng một chủ dự
  án mở staging mà không thấy gì để kiểm. Yêu cầu sửa ở UAT mới đưa họ font lên trang.
- **Điều cần chủ dự án quyết trước production:** PR 4 công bố họ font với ba giá trị mặc định chưa ai xác nhận: tên
  "Thần Nhân", giấy phép OFL-1.1, không có ảnh bìa gốc. Chúng sẽ lên production ở lần release `staging` → `main` kế tiếp.
- **Điều run này cho thấy cần sửa** (đã sửa trong sản phẩm, `bb490f4` đến `baf7b1d`, CI 621 test):
  - Reviewer, PM agent (nghiệm thu) và tester không xem được file developer để lại (font đã dựng, ảnh chụp), nên duyệt
    bằng suy luận. Nay mỗi agent nhận file của các agent trước trong `.aipf/outputs/` và phải tự mở ra đánh giá; khung
    UAT trên console hiện file của mọi vai trò, không chỉ tester và operator.
  - Tester báo `pass` khi AC 2, 4, 5, 7 chưa kiểm; PM agent duyệt khi AC 4 "không kiểm được" và AC 5 "suy ra".
    Prompt của hai vai trò nay cấm điều đó: AC chưa kiểm được thì phải nói rõ và không được tính là đạt.
  - PM agent viết AC mà không ai kiểm được trên cloud, và không nói chủ dự án sẽ kiểm bằng cách nào. Story nay có
    mục **How the person checks it**.
  - Hướng dẫn UAT của tester bảo chủ dự án chạy lệnh ở máy và có bước chờ lỗi 404. Prompt nay yêu cầu các bước
    làm được bằng trình duyệt trên staging.
  - Title của OF-5 mất dấu nháy đóng; ghi chú gửi PR có hai dấu chấm; ticket môi trường giữ title là yêu cầu thô
    (nay được đổi theo title PM agent viết); PM agent trả lời bằng tiếng Anh ở vòng ba (nay theo ngôn ngữ của yêu cầu).
- **Chưa sửa:** reviewer #3 duyệt khi bản build của chính nó chưa xong, và mất 936 s cho một PR 69 dòng; mỗi phiên
  developer và reviewer mất 3 đến 8 phút chuẩn bị môi trường; operator hai lần thấy
  `getaddrinfo ENOTFOUND workers.cloudflare.com` trong log staging; deployment này chưa có knowledge base và
  memory của dự án còn trống; sandbox nhẹ (PM, designer, tester, operator) không có môi trường của repo.
- OF-5 trên Jira vẫn mang title thiếu dấu nháy; OF-6 và OF-7 vẫn mang title là yêu cầu thô (bản sửa chỉ áp dụng cho run sau).

### Một console cho mọi dự án (aipf-sdlc `2baf683`, `2ac39b6`, `78260b4`, `ce78ebb`, 2026-12-17)

Bản `baf7b1d` nối hai dự án bằng `PROJECTS` (đăng nhập ở dự án này thì mở được dự án kia) chỉ tồn tại vài giờ. Chủ
dự án yêu cầu: console của PO/PdM là một địa chỉ duy nhất quản lý nhiều dự án; bắt đầu việc ở dự án nào thì các màn
hình sau đó chỉ thuộc dự án đó; đổi dự án thì về màn hình chính; nhiều dự án chạy cùng lúc, mỗi dự án nhiều run,
mỗi run một nhánh.

- **Worker riêng cho console.** Environment `console` (`KIND=console`, `PROJECTS="aipf-of aipf-otlx"`) deploy
  Worker `aipf-console`: trang console, phần đăng nhập, một D1 chỉ chứa người dùng, và service binding tới
  entrypoint `Console` của từng dự án. Nó không có container, connection hay dữ liệu của dự án.
- **Dự án đứng sau console.** Dự án ghi `CONSOLE=aipf-console` trong `settings.env`. Khi đó trang và phần đăng nhập
  riêng của dự án đóng lại (`/console` chuyển hướng sang console chung), dự án chỉ nhận lời gọi từ console đó, và
  tính role của người dùng theo bảng user của riêng nó. Ai không có tên trong bảng user của dự án thì không thấy dự
  án đó.
- **Màn hình chung** (`/console`, "All projects"): khung giao việc có ô chọn dự án, các run đang chạy và các việc
  đang chờ người (UAT, câu hỏi của agent, PR) của mọi dự án, và thẻ của từng dự án.
- **Màn hình riêng** (`/console/p/<dự án>`): Workspace, Runs, Inbox, Setup của một dự án, như console cũ. Giao việc
  ở màn hình chung thì trang mở thẳng run đó trong dự án của nó. Đổi dự án thì về màn hình chính qua breadcrumb ở
  thanh trên cùng.
- **Chạy song song.** Mỗi dự án vẫn có Worker, D1, R2, container và hàng đợi riêng nên các dự án chạy độc lập.
  Trong một dự án, mỗi work item có một run trên nhánh `agent/KEY`; staging lease và merge queue xếp hàng các bước
  dùng chung. Work item, memory, knowledge base, login Claude và chi phí vẫn riêng từng dự án.
- **Người dùng.** Mật khẩu và TOTP nằm ở console (`AIPF_ENV=console … console-user create|reset|disable`); role nằm
  ở từng dự án (`AIPF_ENV=<dự án> … console-user member EMAIL --group admin|operator|viewer`).
  `console-user copy --from aipf-of` đã chép admin sang một lần, nên **mật khẩu và authenticator của console chung
  là của console `aipf-of` cũ**.
- **Đã deploy (2026-12-17):** `aipf-of`, `aipf-otlx` và `aipf-console`. Thứ tự: các dự án trước, console sau.
  `aipf-of` mất khoảng 17 phút (dựng và đẩy image), `aipf-otlx` khoảng 3 phút, console dưới một phút. Worker mới trả
  lời chập chờn trong khoảng một phút đầu. Lấy địa chỉ bằng `AIPF_ENV=console providers/cloudflare/aipf.sh console`.
- **Đã kiểm trên bản đang chạy:** không đăng nhập thì mọi lời gọi API của console nhận 401, API console của riêng
  dự án nhận 404 (kể cả khi gửi header giả), địa chỉ console cũ chuyển hướng sang console chung. Với một viewer tạm
  (tạo cho lần kiểm, đã xoá): đăng nhập, danh sách dự án kèm role, overview của cả hai, 403 khi viewer ghi, dự án
  mất khỏi danh sách khi người đó không còn là thành viên, và 401 ở mọi nơi khi người đó bị disable ở console.
- **Đã kiểm trên trình duyệt** (Chrome headless, một viewer tạm thứ hai, đã xoá): mở link vào một dự án khi chưa
  đăng nhập thì sau khi đăng nhập quay lại đúng màn hình đó; màn hình chung hiện cả hai dự án kèm role, ô "Give
  work" (từ chối với viewer), "Working now" và "Needs a person"; mọi màn hình của một dự án, trang run OF-5 với dữ
  liệu thật, đường quay về màn hình chung, dự án còn lại, trang báo dự án không tồn tại, và bề rộng điện thoại.
  Lượt kiểm tìm ra hai lỗi hiển thị trên điện thoại, đã sửa (`78260b4`, `ce78ebb`): dòng tóm tắt bắt đầu bằng dấu
  chấm giữa, và nhãn của run đang chờ tràn ra ngoài thẻ. Chỉ deploy lại `aipf-console` vì nó phục vụ trang; hai dự
  án vẫn chạy `2ac39b6`.
- **Chưa kiểm** (cần chính chủ dự án đăng nhập, hoặc một run thật): giao việc từ màn hình chung (việc này tạo work
  item và run thật), mở claude.ai từ đó, đính kèm file.

### Vai trò và môi trường của run (aipf-sdlc `6131bb6`, `e495f63`, 2026-12-17)

- Designer chỉ chạy khi PM agent nói work item cần thiết kế, hoặc khi run yêu cầu.
- Tester kiểm cả story lẫn bản release trong một phiên sau khi deploy staging; không còn operator agent.
- Reviewer không chuẩn bị lại môi trường và không duyệt trước khi các kiểm tra của chính nó xong. Reviewer và bước
  nghiệm thu của PM agent vẫn là hai phiên riêng.
- **Môi trường chuẩn bị một lần cho mỗi run** (Cloudflare): khi run bắt đầu, một Builder chuẩn bị nhánh gốc; mọi
  phiên của run khởi động từ một bản sao của nó, mỗi phiên vẫn có container riêng. Run sau trên cùng commit và cùng
  image dùng lại bản lưu trong ba ngày. Phiên nào không có bản lưu thì tự chuẩn bị như trước.
- **Chưa có run thật nào sau các thay đổi này.** Số để so: OF-5 mất 1423 s trên 2837 s cho việc chuẩn bị môi trường.

Giới hạn còn lại:

- Ảnh `ref/` của `open-font` chỉ ở máy: `compare`, `fit`, `measure` không chạy trên cloud.
- `GET /health` của `on-thi-lai-xe` do trang SPA trả, nên chỉ cho biết máy chủ đã lên.
- `aipf.sh up` và `deploy` dựng image bằng Docker ở máy: lần dựng và mỗi lần đổi image vẫn cần một máy.
  Đổi `system.packages` hay bước cài đặt của repo thì phải `aipf.sh deploy` lại.
- Token GitHub của hai deployment là token của `gh` trên máy (quyền rộng, mọi repo). Nên thay bằng một
  fine-grained token cho từng repo (mục 6).
- Tin nhắn Slack của hai deployment vào cùng kênh với POC.

### Run thứ tư: OF-8 trên `aipf-of` (2026-12-17, 10:32 đến 11:04 UTC, chủ dự án dừng)

- Giao việc từ màn hình chính của console chung: tạo được work item và run.
- Môi trường chuẩn bị một lần cho cả run: 197 giây, 14,4 MB. Session sau chỉ chờ 1 giây (OF-5: 1423 giây rải
  trong các session).
- 4 session (PM, developer hai lượt, reviewer), 1,85 USD theo giá niêm yết.
- Lỗi: Builder của bước CI treo ở `git fetch` 20 phút, vì git không có giới hạn thời gian. Đã sửa ở aipf-sdlc
  `0d88831`: lệnh git ra mạng có giới hạn 300 giây, tự dừng khi dưới 1 kB/s trong 60 giây, thử tối đa ba lần.
  Đã deploy; chưa thấy chạy trong container thật.
- File đính kèm lúc giao việc là một `.textClipping` (154 byte), không phải ảnh; developer phải hỏi lại.
- Dấu vết của run đã xoá để test lại: PR đóng, nhánh xoá, data trong store xoá, work item về Open, item Dev huỷ.

### Run thứ năm: OF-8 lần hai trên `aipf-of` (2026-12-18, 00:05 UTC, tới UAT lúc 00:30)

- Cả luồng chạy thông trong 24 phút: môi trường 184 giây, PM, developer (một lượt), reviewer và CI, PM duyệt PR,
  merge vào `staging`, deploy, tester pass. 5 session, 1,95 USD theo giá niêm yết.
- Hai lỗi chủ dự án nêu ở bước UAT: panel UAT không có chỗ nhập feedback (nó nằm trong hộp thoại sau nút bấm);
  staging không hiện kết quả vì họ font còn là bản nháp, tester không để lại hướng dẫn UAT.
- Đã sửa ở aipf-sdlc `6ba5928`, `39be486`: panel UAT có ô feedback (Fix và Revert bắt buộc có, Approve tuỳ chọn);
  prompt của PM, developer, PM duyệt và tester lấy mặc định là kết quả phải nằm đầy đủ trong sản phẩm trên
  staging, kèm các file output. Staging không phải là phát hành; lên production vẫn do người quyết.
- Dấu vết đã xoá: run dừng, PR 6 được revert trên `staging`, data trong store xoá, work item trả về yêu cầu gốc,
  comment xoá, item Staging huỷ. Workflow của Jira không cho từ Approved về Open, nên work item nằm ở Approved.

### Run thứ sáu: OF-8 lần ba trên `aipf-of` (2026-12-18, 02:21 đến 04:25 UTC, Done, chủ dự án duyệt UAT)

- Run đầu tiên đưa kết quả lên staging rồi kết thúc: PR 7 merge vào `staging`, trang họ font mới trả 200 và có
  trong mục lục, chủ dự án nhập ghi chú vào ô feedback mới rồi duyệt.
- Thời gian 2 giờ 04 phút: 41 phút làm việc, 83 phút chờ chủ dự án trả lời một câu hỏi, 3 phút UAT. Môi trường
  chuẩn bị một lần 184 giây. CI 361 và 396 giây, image 54 và 52 giây, deploy staging 428 giây.
- 8 session, 2,16 USD theo giá niêm yết: PM 0,21; developer 0,62 + 0,12 + 0,10; reviewer 0,24 + 0,17; PM duyệt
  0,19; tester 0,41.
- Điểm chưa tốt, chưa sửa: reviewer và developer hỏi người trước khi đưa kết quả lên staging (quy tắc "staging
  không phải phát hành" mới có ở prompt PM); câu trả lời của người mơ hồ nhưng được hiểu là đồng ý; CI và image
  build chạy hết dù reviewer đã yêu cầu sửa; tester không để lại mục `## UAT guide` (lần thứ hai) và không mở
  staging bằng trình duyệt; work item nằm ở Approved từ lần dọn trước nên agent không chuyển trạng thái được.

### Đợt cải tiến sau run thứ sáu (aipf-sdlc `ae6342e` đến `0d3a659`, CI 700 test, 2026-12-18)

Chủ dự án duyệt cả chín đề xuất sau run thứ sáu và thêm hai quy tắc: prompt của từng vai trò dùng chung cho mọi
dự án, còn quy tắc riêng của dự án nằm trong project memory lưu ngay trong repo; mỗi vai trò giữ một session xuyên
suốt run.

- **Prompt theo vai trò, quy tắc theo dự án (`ae6342e`).** `registry/roles/*.md` không nhắc tên dự án nào. Quy
  tắc của dự án là các note trong `.aipf/memory/` của repo (`project.md` đứng đầu), đọc từ nhánh gốc
  (`staging`), đưa vào prompt của mọi session và chép vào store khi run bắt đầu. Đổi harness thì các note vẫn đi
  theo repo. Thứ tự ưu tiên: quy tắc của vai trò, project memory, tài liệu vận hành của repo (`AGENTS.md`), chỉnh
  sửa của người, work item, handoff. Quy tắc "staging không phải phát hành" nằm ở phần chung của mọi vai trò. Sửa
  file trong `.aipf/` vẫn là thay đổi cần người duyệt.
- **Một session cho mỗi vai trò trong một run (`ae6342e`).** Lần chạy sau của một vai trò (developer lần thử kế
  tiếp, PM lúc nghiệm thu, reviewer và tester vòng sau) tiếp tục cuộc trò chuyện của lần trước: file session của
  engine được lưu cùng transcript và đặt lại vào container kế tiếp. Engine không resume được thì bắt đầu lại từ
  handoff. Các vai trò không dùng chung một session: vai trò viết code không tự duyệt PR của mình.
- **Tester (`ae6342e`).** UAT guide là một file (`$AIPF_REVIEW_DIR/uat-guide.md`); tester pass mà không có file
  thì platform hỏi lại một lần. Tester mở staging bằng lệnh chụp màn hình mà project memory chỉ ra, mỗi tiêu chí
  cần nhìn bằng mắt một ảnh; ảnh hiện ở màn hình UAT cùng các output khác. Ảnh đính kèm của work item có trong
  workspace của mọi vai trò.
- **Câu hỏi có sẵn đáp án (`a479cc0`).** Agent hỏi kèm 2 đến 4 phương án; console hiện mỗi phương án một nút và
  một ô ghi chú. Vẫn trả lời bằng chữ tự do được.
- **Push notification (`de5bf86`).** Bật bằng nút chuông của console ("Notify me when a run waits", mặc định
  tắt). Web Push không mang nội dung: không thông tin nào của run đi qua dịch vụ push. iOS cần thêm console vào
  Home Screen.
- **Dừng CI và image build khi reviewer yêu cầu sửa (`7199db7`).** Chỉ khi developer agent chắc chắn sẽ sửa (PM
  agent là người duyệt, không đổi dependency hay file được bảo vệ, còn lượt thử). Phép kiểm bị dừng ghi là
  `stopped`.
- **Mở lại work item khi có run mới (`b9ac9c4`).** Workflow của tracker không có đường quay lại thì run vẫn
  chạy, console ghi work item đang nằm ở trạng thái nào.
- **Thời gian từng phase của build, CI dùng lại môi trường của run (`64f53f0`).** Console liệt kê thời gian từng
  phase dưới timeline. CI lấy lại môi trường đã chuẩn bị của run và bỏ lệnh setup khi các file quyết định
  dependency không đổi. Deploy staging (428 giây ở run thứ sáu) mới được đo theo phase, chưa rút ngắn.
- **Sửa lỗi khôi phục môi trường (`0d3a659`).** CI trên `main` đỏ một lần: `tar` thoát trước khi luồng giải nén
  kết thúc nên bước khôi phục báo lỗi dù archive nguyên vẹn. Đã sửa và thêm test; tái hiện trong Docker 20/20 lần
  lỗi trước khi sửa, 0/20 sau khi sửa.
- **`open-font`, nhánh `staging` (`93102ac`).** `.aipf/memory/project.md` gồm: nhánh và môi trường; việc giao
  qua AIPF đã cho phép sẵn, không hỏi lại (nhánh `agent/<KEY>`, PR vào `staging`, đưa họ font mới hoặc bản nháp
  lên site với các giá trị mặc định của repo); việc vẫn của chủ repo (`main` và production, đổi giấy phép hoặc tên
  họ đã lên production, xoá, đổi visibility, ảnh bìa gốc, thu thêm dữ liệu người xem, đưa font lên site khác), ghi
  vào mục "Cần chủ repo quyết" thay vì dừng run để hỏi khi phần còn lại vẫn lên staging được; ảnh mẫu; ảnh
  developer để lại; lệnh chụp màn hình của tester; các phép kiểm. `AGENTS.md` trỏ tới file này.
  `.aipf/environment.yaml` đặt `CLOUDFLARE_CF_FETCH_ENABLED: "false"` để hết dòng `ENOTFOUND` trong log staging.
  `main` của `open-font` không đổi.
- **Deploy.** Ngày 2026-12-18 (07:10 đến 07:37 UTC) lên `aipf-otlx`, `aipf-console` và `aipf-of` cùng các Worker `-uat`, lúc không có session nào chạy. `aipf-of` phải thử ba lần: image (1,16 GB) build xong nhưng hai lần đầu registry không trả lời kịp khi chốt một layer lớn. Mỗi lần deploy clone mới `main`, thư mục `.git` khác đi nên layer cài đặt bị build và upload lại từ đầu.
- **Kiểm trên run thật:** xem "Run thứ bảy" bên dưới. Còn chưa kiểm: session Remote Control của developer chưa
  lưu cuộc trò chuyện, push notification trên trình duyệt thật, câu hỏi kèm lựa chọn, mở lại work item. Chưa có
  knowledge base cho `aipf-of`.

### Run thứ bảy: OF-14 trên `aipf-of` (2026-12-18, 07:55 đến 08:53 UTC, Done, chủ dự án duyệt UAT)

- Việc giao từ console: làm mịn họ font của OF-8. PM tự viết 5 acceptance criteria, dẫn project memory, không hỏi
  gì. PR 8 merge vào `staging`, staging chạy commit `709c280`, chủ dự án duyệt UAT.
- Thời gian 58 phút: 49 phút làm việc, 9 phút chờ chủ dự án (hai lần review PR 161 và 199 giây, UAT 185 giây).
  Môi trường chuẩn bị một lần 194 giây. CI 440 và 396 giây (prepare 212 và 192, unit test 203 và 178), image 50
  giây rồi 4 giây (dùng lại), deploy staging 425 giây (rollout 423).
- 8 session, 1,97 USD theo giá niêm yết (run thứ sáu: 2,16): PM 0,22; một cuộc trò chuyện của developer 1,16
  (0,77 + 0,19 + 0,21); một cuộc trò chuyện của reviewer 0,35 (0,15 + 0,08 + 0,12); tester 0,24. Console hiện
  8,19 USD vì cộng nhiều lần chi phí cộng dồn của cùng một cuộc trò chuyện.
- **Đã chạy đúng trên run thật:** project memory có trong mọi session; mỗi vai trò một cuộc trò chuyện (session
  sau nối tiếp session trước, đọc khoảng 112k đến 128k token từ cache, 0,08 đến 0,21 USD, 1 đến 2 phút); reviewer
  yêu cầu sửa thì CI dừng sau 58 giây và developer làm lại sau 4 giây, không hỏi người; tester mở staging, để lại
  3 ảnh chụp (một ảnh ở khổ điện thoại) và UAT guide; mỗi môi trường một ticket (OF-15 Dev, OF-16 Staging).
- **Điểm chưa tốt, chưa sửa:**
  - PR đến tay chủ dự án hai lần, PM agent không được duyệt lần nào: PR sửa `AGENTS.md` (file được bảo vệ), mà
    quy tắc của chính dự án bắt mọi việc về font phải cập nhật file đó.
  - Lần review đầu không thấy ảnh nào của developer: console lấy session mới nhất của mỗi vai trò, session thứ
    hai của developer (sửa một dòng tài liệu) không để lại file. Chủ dự án yêu cầu sửa, thêm một vòng khoảng 12
    phút.
  - Vòng thứ ba chạy lại toàn bộ CI (396 giây) trên commit đã qua CI.
  - Session đầu của developer xong việc ở giây 518 nhưng tới giây 1.002 mới đóng, do các monitor cũ đánh thức.
  - CI cài đặt lại từ đầu vì `.aipf/` trên `staging` khác `main` trong image; chỉ mất khoảng 15 giây, phần nặng
    là `./font site` và `./font all` của repo (mỗi lệnh khoảng 200 giây).
  - `./font compare` (một acceptance criterion) không đo được vì sandbox không có ảnh `ref/`.
- **Chưa gặp trong run này:** câu hỏi kèm lựa chọn, push notification (chưa trình duyệt nào đăng ký), mở lại
  work item.

### Đợt sửa sau run thứ bảy (aipf-sdlc `ace7ae6` đến `c456d91`, CI 712 test, deploy 2026-12-18)

Năm trong bảy điểm của run OF-14 đã làm và đã deploy lên `aipf-console`, `aipf-otlx`, `aipf-of`. Chưa điểm nào được đo
trên run thật.

- **Chi phí của session:** Claude Code báo chi phí cộng dồn của cả cuộc trò chuyện trong mỗi `result`, kể cả sau khi
  nối tiếp; token thì theo từng lượt. Runner giữ tổng của cuộc trò chuyện trong bản ghi session, chuyển cho session
  sau của cùng vai trò, và chỉ tính cho mỗi session phần nó thêm vào. Session nối tiếp đầu tiên sau lần deploy này
  vẫn hiện cả cuộc trò chuyện một lần, vì bản ghi cũ chưa có tổng.
- **Kết thúc session:** câu trả lời cuối có dòng `Verdict:` của vai trò, hoặc dòng `Session: done` với vai trò
  không có verdict, là câu kết. Sau 20 giây mà engine còn chạy (vì lệnh nền còn sót) thì runner dừng engine và ghi
  lại các lệnh đó; nội dung và verdict giữ nguyên. Prompt của các vai trò đã nêu quy ước này.
- **CI:** sau bước checkout, CI hỏi control plane xem CI của chính run này đã qua trên commit đó chưa. Đã qua thì
  không chạy lại, console ghi "CI passed on this commit earlier in the run, not run again". Chỉ CI thành công mới
  được ghi, theo từng run.
- **Bảng review và màn hình UAT:** với mỗi vai trò, hiện file của session gần nhất có để lại file, và ghi rõ khi
  lần làm sau không để lại file nào. Session nối tiếp được báo là thư mục review đã trống, cần để lại file lần nữa.
- **Deploy staging:** log in số giây của từng bước (download, unpack, database, release, stop, start). Run sau sẽ
  cho biết 423 giây rollout nằm ở bước nào; chưa tối ưu gì.
- **Audit trail:** hai thao tác admin trong cùng một mili-giây giữ đúng thứ tự (một test trên CI thỉnh thoảng fail vì
  điểm này).
- **Đăng nhập (câu hỏi của chủ dự án):** xác thực theo người dùng, một tài khoản ở `aipf-console` (mật khẩu và
  authenticator); quyền theo từng dự án, lấy từ bảng `users` của dự án đó. Tài khoản đầu tiên được tạo cho `aipf-of`
  nên mở được mọi dự án có tên người đó. Mật khẩu và TOTP còn sót trong bảng `users` của hai dự án không còn được
  dùng; chờ chủ dự án đồng ý thì xoá.

### Ba quyết định ngày 2026-12-18 và lựa chọn harness (aipf-sdlc `f378294`, `0a44094`, `87d74b9`, `902ca26`)

Chủ dự án quyết ba điểm còn chờ sau run OF-14, rồi yêu cầu thử harness OpenCode với model qua OpenRouter.

- **Dữ liệu đăng nhập cũ: đã xoá.** Mật khẩu và TOTP trong bảng `users` của `aipf-of` và `aipf-otlx` được đặt về
  rỗng. Tài khoản ở `aipf-console` không bị đụng tới.
- **PM agent duyệt và merge mọi PR; PO/PdM chỉ nghiệm thu UAT.** Setting mới `PERSON_REVIEWS` (cần
  `PR_APPROVAL=pm`) nêu loại PR vẫn phải tới người: `guarded` (file được bảo vệ: workflow CI, `.aipf/`, chỉ dẫn
  của agent), `dependencies`, cả hai (mặc định), hoặc `none`. Cả hai dự án đặt `PR_APPROVAL=pm` và
  `PERSON_REVIEWS=none` (`on-thi-lai-xe` trước đó chưa bật `PR_APPROVAL`). Vẫn tới người: PM agent `escalate`,
  quá 2 lần trả lại, câu hỏi của agent, package mới thêm (hỏi một lần), credential và cấu hình production, và nút
  deploy production. Rủi ro đã báo chủ dự án: thay đổi ở CI, `.aipf/`, `AGENTS.md` hay phiên bản dependency vào
  `staging` mà không có người đọc. Lần deploy đầu fail vì `personReviews is not defined` trong deploy tool, sửa ở
  `0a44094`. Chưa đo trên run thật.
- **Ảnh `ref/` của `open-font` nằm trong repository GitHub** (private), nhánh `staging` commit `70c095c`, thêm
  khoảng 139 MB. Ảnh không lên site public. Sáu mẫu làm trên cloud vẫn chỉ có `ref.json`.
- **Chọn harness khi giao việc.** Ô Start work và hộp thoại Start a run có hai ô chọn harness và model; Setup ghi
  mỗi harness đã sẵn sàng chưa và còn thiếu lệnh nào. Claude Code trên Claude subscription vẫn là mặc định. Harness
  khác chạy mọi agent của run trên một model, và run chỉ nhận model có trong `OPENCODE_MODELS` của deployment.
- **OpenCode qua OpenRouter.** Model dạng `openrouter/<vendor>/<model>`, key `OPENROUTER_API_KEY`
  (`aipf.sh openrouter-key`). Hai dự án đặt
  `OPENCODE_MODELS=openrouter/qwen/qwen4-max,openrouter/~deepseek/deepseek-pro-latest` (model đầu là mặc định, theo
  chủ dự án). Mỗi lần deploy đọc giá, giới hạn và khả năng đọc ảnh từ danh sách public của OpenRouter (ngày
  2026-12-18: qwen4-max $1,425 / $4,275 mỗi 1 triệu token in / out, đọc được ảnh; DeepSeek pro $0,66 / $1,98, chỉ
  text), rồi khai báo cho OpenCode. Lý do: OpenCode 2.2.5 chưa biết model mới và giá trong catalog của nó cũ, mà
  giới hạn chi phí của session ($3 và $5) tính theo giá này. Lời gọi đặt tên session cũng dùng đúng model của run.
  Session chỉ nhận key của nhà cung cấp model, không nhận token của Claude subscription.
- **Đã kiểm:** CI (toàn bộ test, có test mới cho adapter, biến khởi động session, form của console, deploy tool và
  orchestrator); adapter chạy trong image thật với một server giả thay OpenRouter (chi phí $0,0018525 cho 1000
  token in và 100 token out, đúng giá khai báo). **Chưa kiểm:** lời gọi thật qua OpenRouter, giao diện trên trình
  duyệt, một run thật.
- **Cần lưu ý khi dùng OpenRouter:** prompt, code và mọi thứ agent đọc được gửi tới OpenRouter và nhà cung cấp
  model. Với `open-font`, qwen4-max đọc được ảnh nên ảnh `ref/` có thể rời khỏi hệ thống, trái quy tắc 2 của
  `AGENTS.md`, trừ khi chủ dự án cho phép. Session OpenCode không nối tiếp cuộc trò chuyện của vai trò như Claude
  Code. Mỗi run trên engine khác cần chủ dự án duyệt (engine, model, việc, lý do, chi phí dự kiến).
- **Deploy (2026-12-18):** `aipf-console` 17 giây, `aipf-otlx` 3 phút 17 giây, `aipf-of` thành công ở lần thử thứ 7
  (sáu lần timeout khi push layer lớn của image lên registry, mỗi lần khoảng 15 phút). Chủ dự án hỏi cách gom phần
  chung về `aipf-console`; hai mức đã nêu (tách image thành base chung và lớp riêng của repo; hoặc một Worker chạy
  control plane cho mọi dự án). Chủ dự án chọn mức 1 và bảo lưu mức 2 vào backlog.
- **Image tách làm ba và `deploy --all` (2026-12-19, sản phẩm `8b63592`, CI xanh, đã deploy).** Nguyên nhân deploy
  chậm: mỗi lần deploy clone lại repo nên setup và unit test của repo chạy lại (open-font: 305 giây), và image được
  build, push năm lần (mỗi container class một lần). Nay có ba image đặt tên theo nội dung: `aipf-base` (công cụ
  chung của mọi dự án), `<app>-env` (`main` của repo đã setup và test, tên theo commit), `<app>-box` (runner của
  platform, push một lần cho cả năm class). Deploy chỉ build và push phần đổi nội dung; registry đã có image thì
  không build, không push, container giữ nguyên. Một lệnh cho cả ba Worker:
  `AIPF_ENV=console providers/cloudflare/aipf.sh deploy --all`. `IMAGE_SALT` trong `settings.env` buộc build lại cả
  ba. **Đo được:** lần deploy đầu trên image mới 20 phút 46 giây (`aipf-otlx` 2 phút 41 giây, environment build 35
  giây; `aipf-of` 17 phút 44 giây, environment build 355 giây, push lỗi hai lần ở registry rồi qua ở lần ba; console
  21 giây); lần hai không đổi gì 2 phút 11 giây cho cả ba (56, 54 và 21 giây), không container application nào bị
  sửa. Chỉ đổi runner: chỉ build lại box, 1 giây ở local (chưa đo push). **Chưa kiểm:** container khởi động trên
  Cloudflare từ image mới (run kế tiếp sẽ cho thấy; ở local image chạy và runner load được). Các repository cũ theo
  từng class trong registry và image Docker cũ ở máy local chưa dọn.
- **Mức 2 (bảo lưu):** một Worker giữ control plane của mọi dự án, mỗi repo chỉ còn image runtime, Worker `-uat` và
  dữ liệu. Ghi trong backlog của sản phẩm (`docs/control-plane-backlog.md`), chưa lên lịch. Cái giá: secret của mọi
  dự án nằm trong một Worker, một lần deploy hỏng dừng mọi dự án, địa chỉ webhook đổi, sửa lớn.

### Run thứ tám: OF-17 trên `aipf-of` (2026-12-19, 00:16 đến 02:41 UTC, chủ dự án cho dừng)

- Chủ dự án giao từ console, chọn OpenCode, mọi vai trò dùng `openrouter/qwen/qwen4-max`. Đây cũng là run đầu tiên
  trên image tách ba và với PM agent duyệt mọi PR. Run dừng sau 2 giờ 24 phút theo yêu cầu của chủ dự án; nhánh
  `agent/OF-17` và PR 9 được giữ, chưa lên staging.
- 7 session, 8,61 USD, 8520 giây làm việc (theo CLI, tính bằng giá niêm yết của OpenRouter; chưa đối chiếu hoá đơn
  OpenRouter): PM 270 giây, 0,36; developer 1: 2185 giây, 2,08, bị dừng ở giới hạn 80 lượt; developer 2: 2420 giây,
  2,08, bị dừng ở giới hạn 40 phút; developer 3: 1662 giây, 1,41, mở PR 9; reviewer 3: 686 giây, 1,12, yêu cầu sửa
  (hai lỗi thật); developer 4: 1172 giây, 1,36; reviewer 4: 125 giây, 0,21, kết thúc do lệnh dừng.
- **Lỗi 1 của platform:** session developer bị dừng ở giới hạn thì chưa commit gì, session sau làm lại từ đầu. Hai
  session đó tốn 4,16 USD và 77 phút.
- **Lỗi 2 của platform:** không commit nào của repo lên được staging. Bản phát hành là cả checkout cùng phần setup;
  checkout tăng từ 70 MB lên 205 MB khi ảnh `ref/` vào Git, và một bản phát hành tối đa 300 MB. Bước upload lỗi HTTP
  413, nhưng lỗi không được báo vì reviewer yêu cầu sửa làm dừng cả bước Checks.
- **Đã chạy đúng:** container khởi động từ image `<app>-box` mới; môi trường chuẩn bị một lần, mỗi session khôi phục
  trong 6 đến 9 giây; CI trên nhánh của run.
- **Còn thấy:** session OpenCode kết thúc với exit 130 và lỗi `ECONNRESET` khi bị dừng; developer 3 cũng kết thúc
  như vậy dù runner không dừng nó (push, PR và Jira đã xong), chưa rõ nguyên nhân.

### Đợt sửa sau run thứ tám và PM watch (aipf-sdlc `383886a`, `e338569`, CI xanh, deploy 2026-12-19)

Chủ dự án yêu cầu sửa platform và có cơ chế để PM định kỳ theo dõi run, thấy bất thường thì dừng, báo cáo và chờ chủ
dự án quyết. Đã deploy lên cả ba Worker trong 2 phút 57 giây (chỉ build và push lại image runner). Chưa điểm nào được
đo trên run thật.

- **PM watch.** Reconciler chạy 5 phút một lần và kiểm mọi run đang chạy theo bốn quy tắc: hai session liên tiếp
  của một vai trò đều bị dừng ở giới hạn; cùng một lỗi lặp lại hai lần liên tiếp (reviewer yêu cầu sửa: ba lần); chi
  phí vượt `RUN_WATCH_COST_USD` (mặc định 15 USD); thời gian vượt `RUN_WATCH_MINUTES` (mặc định 180 phút, không tính
  lúc chờ người). Khi vi phạm: run dừng, nhánh và PR được giữ; work item nhận một báo cáo (lý do, từng session, chi
  phí, thời gian) và nhãn `aipf-needs-person`; kênh chat nhận một dòng. Chủ dự án chọn: giao lại work item để làm
  tiếp từ nhánh cũ, để nguyên, hoặc reset. Tắt bằng `RUN_WATCH=off` trong `settings.env`. Với OF-17, quy tắc đầu sẽ
  dừng run sau developer 2, ở mức 4,52 USD thay vì 8,61.
- **PM watch là quy tắc, không phải một session LLM.** PM agent đọc run ở mỗi lượt kiểm, và pause thật (dừng rồi
  chạy tiếp đúng chỗ) nằm trong backlog của sản phẩm (`docs/control-plane-backlog.md`, W1 và W2).
- **Bản phát hành của staging bỏ được thư mục:** `environments.staging.exclude` trong `.aipf/environment.yaml` của
  repo. `open-font` bỏ `ref` và `quang-cao` (trang không đọc hai thư mục này); đã có trên `staging` (`45a41e5`) và
  trên `agent/OF-17` (`6f7ddd4`).
- **Lỗi build image thuộc về platform thì chuyển cho người,** không tốn thêm lượt developer.
- **Session developer bị dừng ở giới hạn** thì commit và push phần đang làm lên nhánh của run; lượt sau làm tiếp.
- **Check lỗi được ghi ngay,** reviewer yêu cầu sửa không còn che mất.
- **Lệnh mới:** `aipf.sh stop KEY [lý do]` dừng một run và giữ nhánh, PR.
- **Chưa làm:** phần đang làm của session bị dừng từ bên ngoài (lệnh stop, PM watch) chưa được giữ (W3); run do PM
  watch dừng chưa hiện ở mục "Needs you" của console (W4); `stop` và phần kiểm setting của CLI chưa có unit test.

### Run thứ chín: OF-17 làm tiếp, giao qua CLI (2026-12-19, 05:22 đến 06:06 UTC, xong)

- **Cách giao:** lệnh `aipf start` với access token của agent cá nhân (run ghi `startedBy` là "token claude-agent").
  Claude Code trên subscription, mọi role dùng `claude-sonnet-5-5`. Run đi tiếp từ nhánh `agent/OF-17` (`6f7ddd4`)
  và PR 9.
- **Kết quả:** tới UAT sau 42 phút 27 giây, một lượt, không lỗi, PM watch không dừng. Chủ dự án duyệt UAT sau 1 phút
  53 giây, kèm ghi chú là các góc chữ còn nham nhở. CLI ước tính 0,96 USD (subscription là phí cố định), 984 giây
  agent làm việc.

| Session | Agent làm (giây) | Turn | Ước tính (USD) | Kết quả |
|---|---|---|---|---|
| PM | 29 | 4 | 0,17 | `ready` |
| Developer | 767 | 10 | 0,14 | `pr`, không có commit mới |
| Reviewer | 33 | 9 | 0,19 | `approve` |
| PM nghiệm thu | 32 | 5 | 0,14 | `approve` |
| Tester | 123 | 22 | 0,32 | `pass` |

- **Thời gian các bước:** dựng môi trường của run 197 giây; CI 393 giây, rồi 385 giây lần nữa sau khi cập nhật
  nhánh; image 68 và 52 giây (`exclude` giữ bản phát hành dưới giới hạn, lần đầu thấy trên run thật); deploy
  staging 405 giây (rollout 401 giây). Developer mất 12 trong 13 phút cho hai lần `./font all`.
- **Phát hiện (đã xử lý ngày 2026-12-19, xem "Sửa sau run thứ chín" ngay bên dưới):**
  1. Run đi tiếp từ PR đang mở không cập nhật được PR: `update_pull_request` báo run chưa có PR.
  2. Work item giữ trạng thái "Under Review" của run bị dừng trước đó; agent chuyển trạng thái không được.
  3. UAT duyệt kèm ghi chú thì run kết thúc; ghi chú chỉ được chép lên Jira, không sinh việc tiếp theo.
  4. CI chạy hai lần, 13 trong 42 phút; CI không dùng lại môi trường của run.
  5. Rollout staging 401 giây.
  6. Tiêu chí nghiệm thu đều đạt, nhưng ảnh `xem` của developer cho thấy các chữ vẽ thêm ngoài 12 chữ trên bìa
     đậm nhạt không đều; reviewer và PM nghiệm thu không nêu.
- **Chưa kiểm:** staging (tôi không tự mở), các góc chữ mà chủ dự án nhắc, mô tả của PR 9.

**Sửa sau run thứ chín (2026-12-19).** Sản phẩm ở `38bfb4b`, CI 784 test đạt, đã deploy cả ba Worker. Chưa có
run nào sau lần deploy, nên chưa điều nào được thấy trên run thật.

| Phát hiện | Cách xử lý | Trạng thái |
|---|---|---|
| 1. Run đi tiếp không cập nhật được PR | Run nhận PR đang mở trên nhánh của nó làm PR của mình | Đã sửa, có test |
| 2. Trạng thái Jira kẹt | Chuyển tới trạng thái đang có thì trả `already: true`; workflow Jira của OF: "Reopen" đi được cả từ "Under Review" | Đã sửa; workflow của OTLX đổi cùng ngày, giống OF |
| 3. UAT duyệt kèm ghi chú không sinh việc | Ghi chú thành một work item đề xuất (nhãn `aipf-proposed`, liên kết với work item của run); không agent nào làm cho tới khi có người start run. Bỏ tick ở màn hình UAT, hoặc `--no-follow-up` trên CLI, nếu chỉ là nhận xét | Đã sửa, có test |
| 4. CI chạy hai lần | Runner merge nhánh gốc vào nhánh cũ trước khi developer làm, rồi push; conflict thì báo developer ngay | Đã sửa; phần git kiểm trong repo thử |
| 5. Rollout staging 401 giây | Không phải lỗi platform: 380 giây là lệnh release của chính dự án (`./font site`) trên container Staging `standard-1` | Không đổi; chờ chủ dự án chọn |
| 6. Chất lượng lọt qua các agent | Prompt của năm vai trò: developer nhìn toàn bộ kết quả và ghi **Known defects**; reviewer trả `changes` khi có lỗi người nhìn là thấy; PM nghiệm thu và tester ghi phần thấy ngoài tiêu chí; PM viết tiêu chí về mức hoàn thiện khi kết quả được đánh giá bằng mắt | Đã đổi prompt; chưa đo |
| Developer chạy `./font all` hai lần | Prompt: lệnh mất nhiều phút thì chạy một lần và giữ output | Đã đổi prompt; chưa đo |

Gốc chung của ba điều về thời gian: mỗi lần `./font site` hoặc `./font all` dựng lại cả catalogue trên một luồng;
run này có khoảng chín lần dựng đầy đủ, khoảng 2025 giây, tức ba phần tư thời gian của run. Còn mở: `./font all`
mất khoảng 370 giây trong session của developer và 173 giây trong Builder, cùng cỡ `standard-3`; chưa rõ nguyên
nhân.

**Run thứ mười: OF-21, build tăng dần cho công cụ của open-font (2026-12-19).** Giao qua CLI theo lựa chọn của chủ
dự án; Claude Code, Sonnet 5.5 cho mọi vai trò; run đầu tiên sau các bản sửa ở trên. Tới UAT sau 44 phút 24 giây,
không lỗi, không chạy lại, 2,26 USD theo ước tính của CLI.

| Bước | Giây |
|---|---|
| PM | 71 |
| Designer (khoảng 2 phút chờ môi trường của run, 192 giây) | 221 |
| Developer | 1482 |
| CI, một lần (prepare 186, `test_unit` 4; trước là 173) | 222 |
| Reviewer | 66 |
| Image | 66 |
| PM nghiệm thu | 51 |
| Deploy staging (rollout 404) | 407 |
| Tester | 116 |

- **Số đo của developer:** dựng đầy đủ 249 giây; chạy lại không đổi gì 4,5 giây; sửa một họ 39 giây; sửa một file
  dùng chung 204 giây. 11764 file đầu ra giống từng byte, trừ dấu thời gian trong font.
- **Chưa đo:** prepare của CI ở run này vẫn dựng đầy đủ, vì môi trường của run được chuẩn bị từ nhánh gốc trước
  thay đổi. Từ run sau, prepare được kỳ vọng còn vài giây.
- **Rollout staging không đổi (404 giây):** container Staging mới khởi động chưa có gì để dùng lại.
- **Các bản sửa thấy được trên run:** reviewer, PM nghiệm thu và tester đều nêu phần chưa kiểm và phần thấy ngoài
  tiêu chí; PM thêm tiêu chí về site hoàn chỉnh. Chưa gặp: việc đề xuất từ ghi chú UAT, run đi tiếp, `already: true`.
- **Ghi nhận:** `./font all` nay luôn dựng kèm UFO; phép thử của cache chưa nằm trong CI; danh sách module dùng
  chung của bộ dựng là danh sách cố định, thêm module mới thì phải thêm tay. UAT chờ chủ dự án.

**Developer chạy Opus 5.5, và run thứ mười một: OF-24 (2026-12-19).** Theo lời chủ dự án, developer agent của
`aipf-of` và `aipf-otlx` chạy `claude-opus-5-5`; engine vẫn là Claude Code, bốn vai trò còn lại giữ Sonnet 5.5.
Model của từng vai trò là một dòng trong store của dự án: tab Agents của console ghi nó, và nay công cụ deploy cũng
ghi được (`providers/cloudflare/aipf.sh agents developer claude-opus-5-5`, aipf-sdlc `877de5e`; cùng commit đó bộ
tài liệu của sản phẩm được cập nhật). Access token không đổi được model, theo thiết kế.

OF-24 là run đầu tiên trên cấu hình này, giao qua CLI bằng `aipf work --title --file --attach`: đưa phép thử của
cache vào `./font all` và cho máy kiểm danh sách module dùng chung (hai chỗ hở ghi nhận sau OF-21). Tới UAT sau
35 phút 57 giây, một lần chạy, không lỗi, không hỏi người, 2,48 USD theo ước tính của CLI.

| Bước | Giây |
|---|---|
| PM | 69 |
| Designer (phần lớn là chờ môi trường của run, 203 giây) | 191 |
| Developer, Opus 5.5 (session 973 giây, 32 lượt, 1,57 USD) | 993 |
| CI, một lần (prepare 202, `test_unit` 5) | 245 |
| Reviewer (chạy song song với CI) | 57 |
| PM nghiệm thu | 54 |
| Image | 65 |
| Deploy staging (rollout 402) | 412 |
| Tester | 88 |

- **Kết quả:** PR 11 (6 file, +122 −10) đã vào `staging` ở `21b440f`. Developer giữ danh sách gõ tay và thêm phép
  kiểm chỉ đọc (`tools/build.py --kiem-chung`: mọi import ở mọi độ sâu, kể cả trong hàm); `./font all` chạy phép
  kiểm đó và `cache.py --thu` trước khi dựng, một trong hai lỗi thì dừng.
- **Số đo của developer:** `./font all` khi không sửa gì 5,4 giây trước, 6,2 đến 7,3 giây sau; 11283 file đầu ra
  giống từng byte; ba lần thử cố ý làm hỏng đều dừng với exit 1.
- **Kiểm lại ngoài run** trên commit đã merge: `--kiem-chung` 0,8 giây, đủ; `cache.py --thu` 0,1 giây, đạt; thêm
  một import chưa khai báo thì exit 1, nêu tên module và file.
- **So với OF-21** (developer Sonnet 5.5: 1482 giây, run 2,26 USD, 44 phút 24 giây): bước developer còn 993 giây,
  run 2,48 USD. Hai work item khác nhau, nên đây chưa phải phép so sánh ngang hàng giữa hai model.
- **Vẫn chưa đo:** prepare của CI lại dựng đầy đủ (202 giây), lần này là đúng, vì thay đổi đụng file mà mọi họ
  phụ thuộc. Prepare còn vài giây cần một thay đổi chỉ đụng một họ.
- **Ghi nhận:** PM nghiệm thu và tester không tự chạy `./font all` hay phép kiểm mới (sandbox của PM thiếu một thư
  viện của dự án); cả hai dựa vào log của developer và CI, và có nói rõ. Giới hạn developer nêu: bước web chưa có
  phép kiểm tương tự; module nạp bằng `importlib` theo tên không bị bắt. OF-24 đứng trên mã của OF-21. UAT chờ chủ
  dự án.

### Sáu nâng cấp và năm thử nghiệm từ hai tài liệu philosophy (2026-12-20, aipf-sdlc `fde40d2` đến `b69fde9`)

Chủ dự án yêu cầu ghi các đề xuất vào backlog, làm tất cả, và chạy kiểm chứng bằng Claude Code với Opus. Vì vậy
trong đợt này cả năm role của hai dự án chạy `claude-opus-5-5`, và budget của `open-font` là 100 USD một tháng.

- **Sáu nâng cấp** (các mục O1, O7, O10, O11, O12, O13 của `docs/organisation-backlog.md`), CI xanh, đã deploy
  lên `aipf-of`, `aipf-otlx` và `aipf-console`:
  - **Egress của sandbox** (`EGRESS=off|log|enforce`). Chế độ `log` chạy một ngày trên run thật: `on-thi-lai-xe`
    gọi 5 host từ 32 container, 3 host chưa có trong danh sách (`workers.cloudflare.com`, `api.github.com`,
    `github.com`); `open-font` gọi 3 host từ 8 container, đều có trong danh sách. Không run nào hỏng.
    `enforce` chưa thử.
  - **Duyệt theo mức rủi ro:** PR đụng migration, authentication, secrets hoặc infrastructure thì chuyển cho
    người duyệt. Chưa có PR thật nào thuộc lớp rủi ro đi qua.
  - **Insights:** lý do run không qua lượt đầu, lead time tách ba phần, baseline theo dự án. Chưa nhập baseline.
  - **Readiness check và credential inventory** (`aipf.sh readiness`, `aipf.sh credentials`).
- **Insights trên dữ liệu thật, 7 ngày:**

| Dự án | Run | Thành công | Xong ngay lượt đầu | Chi phí một run xong | Lead time median | Agent làm | Chờ người | Còn lại |
|---|---|---|---|---|---|---|---|---|
| `aipf-of` | 12 | 78% | 57% | 3,04 USD | 2,1 giờ | 6% | 90% | 4% |
| `aipf-otlx` | 5 | 100% | 50% | 1,78 USD | 10,2 giờ | 1% | 98% | 1% |

  Ở `aipf-of`, 7 run không qua lượt đầu: 3 bị reviewer trả lại, 1 do build hoặc check lỗi, 3 thuộc nhóm khác.
- **T1, campaign trên hai dự án** (kiểm link Markdown của repo, hai wave): cả hai run tới UAT ngay lượt đầu.
  OF-33 mất 32 phút 26 giây, 4,08 USD, trong đó khoảng 14 phút là deploy staging; OTLX-20 mất 18 phút 24 giây,
  3,73 USD.
- **T2, schedule chạy đêm** trên `aipf-otlx` (01:00 giờ Việt Nam, dừng giao khi có 5 run đang mở): lần chạy đầu
  là 2026-12-20 18:00 UTC; đọc kết quả sau một tuần.
- **T3, cùng ba việc nhỏ giao cho platform và làm trong một session ở máy** (Opus 5.5 ở cả hai bên):

| Việc | Platform, từ lúc giao tới UAT | Ước tính | Session ở máy | Ước tính |
|---|---|---|---|---|
| Unit test cho một hàm (OTLX-8) | 13 phút 14 giây, qua lượt đầu | 3,01 USD | 142 giây | 0,76 USD |
| README (OTLX-10) | 17 phút 17 giây, một lần reviewer trả lại | 3,24 USD | 63 giây | 0,43 USD |
| Một hàm format nhỏ (OTLX-11) | 13 phút 02 giây, qua lượt đầu | 1,78 USD | 29 giây | 0,20 USD |

  Với việc cỡ này, platform tốn khoảng 6 lần chi phí và 6 đến 27 lần thời gian (ước tính theo giá niêm yết;
  subscription không tính theo token). Đổi lại có review, staging, UAT và dấu vết. Một lần đo được giá trị đó:
  reviewer của platform trả lại README vì mô tả sai đường lên production (ghi là PR vào `main` trước, staging
  sau); bản README làm ở máy có đúng lỗi đó và không ai bắt.
- **T4, một reviewer độc lập đọc lại 14 PR mà platform đã merge:** 0 lỗi mức cao, 1 mức trung bình (một câu trong
  `site/site.json` của `open-font` còn ghi số cũ), 12 mức thấp.
- **T5, readiness check trên hai repo thật:** mỗi dự án 4 đạt, 2 không đạt, 2 chờ người xác nhận. Không đạt: CI
  không chạy trên pull request (mỗi repo chỉ có `deploy.yml` chạy tay), và `main`, `staging` không được bảo vệ.
  Để đóng điểm CI, OTLX-21 đã được giao; PM agent của nó hỏi có được phép thêm workflow CI trong run này không.
  Chủ dự án cho phép (2026-12-20); từ câu trả lời tới UAT mất 8 phút 30 giây, qua lượt đầu, 2,24 USD. PR 7 thêm
  `.github/workflows/ci.yml` (chạy trên `pull_request` vào `staging` và `main`: `npm ci`, `npm run build`,
  `npm test`; quyền `contents: read`, không secret, không deploy) và hai dòng trong `AGENTS.md`. Check "CI / Build
  and unit tests" trên PR 7 xanh. Sau khi merge, readiness của on-thi-lai-xe là 5 đạt, 1 không đạt (branch
  protection), 2 chờ người xác nhận.
- **Một lỗ hổng thấy được từ OTLX-21:** PR 7 không dừng chờ người duyệt. Reviewer agent và PM agent approve, merge
  queue merge vào `staging`. Lý do: lớp rủi ro `infrastructure` cố ý không chứa `.github/`, vì thư mục đó thuộc
  nhóm file được bảo vệ (guarded files: `.github/`, `.aipf/`, `.claude/`, `.agents/`, `AGENTS.md`, `CLAUDE.md`);
  mà cả hai dự án đang đặt `PERSON_REVIEWS=none` (quyết định 2026-12-18), tức là giao nhóm file đó cho PM agent.
  Kết quả: với `none`, một workflow GitHub Actions lên `staging` chỉ qua review của agent, trong khi file GitLab
  CI hay Jenkins luôn thuộc về người. Bước duy nhất của người trước khi merge là câu hỏi của PM agent. Một
  deployment đóng được ngay bằng `RISK_PATHS=.github/workflows/`; có đưa vào mặc định của sản phẩm hay không là
  quyết định của chủ dự án. Vì vậy vẫn chưa có PR thật nào rơi vào một lớp rủi ro.
- **UAT của năm run** (OTLX-8, OTLX-10, OTLX-11, OTLX-20, OF-33) đã được approve ngày 2026-12-20, do agent vận
  hành làm thay theo lời chủ dự án, sau khi kiểm trên commit của `staging`: on-thi-lai-xe `npm ci`, `npm test`
  (104 test, 0 fail; link check 4691 link, 1199 link được cho qua bởi allow-list, 0 hỏng) và `npm run build` đều
  qua; open-font link check 0 lỗi và bắt được link cố ý làm hỏng; các trang staging trả 200. Cả năm ở trạng thái
  Done, chờ release production.
- **Chi phí của đợt kiểm chứng** theo ước tính của CLI: T3 8,03 USD, T1 7,81 USD, OTLX-21 2,24 USD, tổng 18,08 USD;
  nhánh ở máy của T3 thêm 1,39 USD. Cloudflare từ 2026-12-01 đến 20 theo giá niêm yết, trước allowance: `aipf-otlx`
  0,52 USD, `aipf-of` 2,66 USD.

### Continuous Maintenance: lịch quét bảo mật hằng đêm và bộ công cụ quét (2026-12-20)

- **UAT của OTLX-21** đã được approve lúc 05:31 UTC, do agent vận hành làm thay theo lời chủ dự án (chỉ cho run đó).
- **Kiểm tổng thể (khoảng 05:30 UTC, chỉ đọc):** hai dự án không có run nào đang chạy hay chờ. Điểm bất thường đã
  báo chủ dự án: cả hai repo có vulnerability đã công bố trong dependency, trong khi tính năng cảnh báo của nơi giữ
  code đang tắt; `staging` đi trước `main` 14 commit (on-thi-lai-xe) và 26 commit (open-font); open-font còn hai nhánh
  thừa `agent/OF-1`, `agent/OF-29`; egress một ngày qua có vài host ngoài danh sách (`workers.cloudflare.com`,
  `api.github.com`, `github.com`, `clients2.google.com`).
- **Hai lịch mới, đều đang bật:** `c9d4f35b` "nightly-security-scan" trên `aipf-otlx` (02:30 giờ Việt Nam) và
  `5c70399a` trên `aipf-of` (03:00), mỗi lịch tối đa 2 run mở. PM agent quét trước (`npm audit` trên lockfile, thêm
  `pip-audit` với open-font); không có gì thì comment rồi decline; có thì developer nâng lên bản vá thấp nhất trong
  cùng major version, chỉ đổi file khai báo dependency, không `--force`, không package mới; phần không sửa được
  ghi vào mục "Chưa sửa". Cả hai được chạy thử bằng tay lúc 05:35 UTC, mọi role `claude-opus-5-5`.

| | OF-36 (open-font) | OTLX-27 (on-thi-lai-xe) |
|---|---|---|
| Tới UAT | 06:02 UTC, khoảng 27 phút | 06:03 UTC, khoảng 28 phút |
| Chi phí (ước tính của CLI) | 3,73 USD | 8,31 USD |
| Số lượt làm lại | 0 | 1 |
| Pull request | 15, merge vào `staging` 05:48 | 8, merge vào `staging` 06:02 |
| Đã nâng | `wrangler` 4.166.0 → 4.171.0 (kéo `ws` 8.21.0 → 8.23.1) | `hono` 4.6.14 → 4.13.16, `react-router-dom` 6.28.0 → 6.30.6, `vite` 5.4.11 → 5.4.21 |
| `npm audit` trước → sau | 3 high → 0 (133 package) | 12 package (1 critical, 9 high, 2 moderate) → 10 (1, 6, 3), trên 249 package |
| Theo từng advisory | 1 advisory, đã sửa | 110 cặp package–advisory: 60 đã sửa, 50 chưa sửa |
| Phần chạy trên production | Không có: chỉ dùng lúc phát triển và deploy | Có: `hono` (Worker) và `react-router` (bundle) |

- **Phần chưa sửa của on-thi-lai-xe**, mỗi cái cần major version mới hoặc package mới, nên agent để nguyên và liệt
  kê: `react-router` 7 (4 advisory); `vite` 6 (9 advisory, có một cái critical là GHSA-p4f5-76q4-ffq7, chỉ ảnh hưởng
  khi dev server mở ra mạng); `esbuild` dưới `vite` và `tsx`; và chuỗi `wrangler` 4.83.0 (`miniflare` 4 kèm `undici`,
  `ws`, `sharp`; bản vá là `wrangler` từ 4.176.0 với `miniflare` 5). Developer agent chọn `react-router-dom` 6.30.6
  thay vì 6.30.4 như story gợi ý, vì 6.30.4 kéo theo một advisory mới; reviewer và PM agent kiểm lại lý do này.
- **Sai của agent vận hành:** lần quét sơ bộ ở máy đã báo chủ dự án rằng mọi thứ đều vá được trong cùng major
  version. `fixAvailable` của `npm audit` che việc một dependency phải lên major mới. Run thật cho thấy 50 trên 110
  cặp không vá được theo quy tắc của lịch.
- **Phát hiện về platform và về lịch:**
  1. Bước acceptance review của PM agent không đọc được mô tả của pull request (repo riêng tư, không có `gh`, API
     từ chối). Một acceptance criterion về mô tả đó làm OTLX-27 mất một lượt làm lại, khoảng 2,59 USD. Chưa sửa
     trong platform.
  2. Bảng mỗi advisory một dòng (110 dòng) chiếm phần lớn chi phí của developer.
  3. Còn 50 advisory mà quy tắc không cho sửa, nên đêm nào lịch cũng sẽ mở một run vô ích.
  Với điểm 2 và 3, mô tả của hai lịch đã đổi lúc khoảng 06:10 UTC: có phát hiện nhưng không cái nào sửa được theo
  quy tắc thì comment danh sách rồi decline; báo cáo mỗi package một dòng, lưu thêm thành review file, kèm kết quả
  JSON của phép quét trước và sau. Đường "không có gì, PM agent decline" vẫn chưa thấy trên run thật.
- **Bộ công cụ quét** (chủ dự án muốn open source, tự host, và để agent vận hành chọn): OSV-Scanner cho dependency,
  Semgrep Community Edition cho code, gitleaks cho secret. Chưa dùng SonarQube (linter và type check trong CI lo
  phần đó), không dùng Trivy và Renovate. Mỗi dự án một work item, giao lúc khoảng 06:07 và 06:10 UTC: OF-39 và
  OTLX-31. Nội dung: một lệnh chạy cả ba và cho một báo cáo; bước cài trong setup của environment với version cố
  định và checksum; rule của Semgrep ghim theo một commit, giữ trong cache, không chép vào repo; phép tự thử với
  phát hiện cài sẵn; không bao giờ hiện giá trị của secret; không có danh sách bỏ qua. Sau khi merge: hai lịch đêm
  chuyển sang gọi lệnh đó, và các host của công cụ vào `EGRESS_ALLOW` trước khi thử `enforce`.
- **Hai run cài công cụ quét, và hai câu hỏi xin quyền.** Cả hai developer agent dừng lại hỏi người vì bước cài
  nằm trong `.aipf/`. Chủ dự án giao agent vận hành trả lời thay "sao cho hợp lý, để test các tình huống khác
  nhau", rồi sau đó giao luôn quyền duyệt mọi thứ tới hết staging (pull request, UAT, câu hỏi của agent);
  production vẫn là của chủ dự án.

| | OF-39 (open-font) | OTLX-31 (on-thi-lai-xe) |
|---|---|---|
| Câu trả lời (06:40 UTC) | Từ chối, bằng văn bản tự do, kèm lý do và rút một acceptance criterion | Cho phép, nguyên văn lựa chọn của agent |
| Agent làm gì | Để nguyên `.aipf/`; bước cài thành lệnh theo yêu cầu `./font quet --cai` | Sửa đúng một dòng `setup` đã xin; cài lỗi chỉ cảnh báo |
| Ai duyệt pull request | PM agent (PR 16, merge 07:10 UTC) | Người (PR 9): đường dẫn `scripts/security-*` rơi vào risk class "authentication and permissions"; agent vận hành duyệt thay lúc 07:31 UTC |
| Số lượt làm lại | 1: reviewer agent bắt được `--ra <thư mục>` xoá mọi `.json` và `.log` có sẵn | 0 |
| Chi phí (ước tính của CLI) | 11,17 USD | 6,27 USD |
| Tới UAT | 07:17 UTC (70 phút) | 07:33 UTC (84 phút, trong đó khoảng 53 phút chờ người) |
| Lần quét đầu trên repo | osv-scanner 0, semgrep 57 (15 high, 42 medium), gitleaks 0 | osv-scanner 51 (1 critical, 17 high, 26 medium, 7 low), semgrep 115 (medium), gitleaks 0 |

  Điều thấy được: (1) cả hai kiểu trả lời đều được agent làm theo, và reviewer, PM agent nghiệm thu theo các
  criterion còn lại sau khi một criterion bị rút; (2) cùng một loại thay đổi nhưng một bên cần người duyệt, một bên
  không, chỉ vì tên file (risk class xếp theo đường dẫn); (3) bước acceptance review của PM agent vẫn không đọc
  được mô tả của pull request; (4) lời duyệt qua token được ghi rõ trên pull request là của tài khoản nào, qua
  token nào. Cả bốn UAT (OTLX-27, OF-36, OF-39, OTLX-31) do agent vận hành approve theo lời chủ dự án, sau khi
  kiểm staging trả 200 (trang chủ, và `/api/health`, `/api/me` với on-thi-lai-xe); kiểm chức năng dựa vào tester
  agent.
- **Hai lịch đêm đã chuyển sang lệnh quét của repo** (`5c70399a`: `./font quet --cai` rồi `./font quet`;
  `c9d4f35b`: `npm run security:scan`). Dependency sửa theo quy tắc cũ; phát hiện trong code chỉ liệt kê theo rule,
  không sửa, không tắt; secret chỉ nêu rule, file, dòng, commit, không bao giờ hiện giá trị, không viết lại lịch
  sử git. Vì các phát hiện của Semgrep còn nguyên (57 và 115), mỗi đêm lịch sẽ comment danh sách rồi decline cho
  tới khi có người quyết định về chúng. Lần chạy tự động đầu tiên: 19:30 và 20:00 UTC ngày 2026-12-20.
- **Tên gọi:** cụm lịch này là Continuous Maintenance, đứng cạnh CI và CD, gồm bốn nhóm Security, Freshness, Code
  health, Release readiness. Đã viết vào bộ philosophy của aipf-sdlc (`45c16d4`, `ac566cb`): lý do 13 của tài liệu
  01 và việc 19 của tài liệu 02. Không có tài liệu 03: bản nháp đã bỏ sau câu hỏi của chủ dự án.
- **Chi phí của ngày 2026-12-20** theo ước tính của CLI: 18,08 + 8,31 + 3,73 + 11,17 + 6,27 = 47,56 USD.
  Budget tháng của open-font: 56,10 trên 100 USD (14 run) lúc 07:40 UTC.

## 4. Vận hành

Các lệnh dưới đây là của `providers/cloudflare/aipf.sh` trong repo sản phẩm. Chọn deployment bằng
`AIPF_ENV=on-thi-lai-xe` hoặc `AIPF_ENV=open-font`; `AIPF_ENV=console` là console chung (chỉ có `up`, `deploy`,
`console`, `console-user`, `logs`, `down`).

| Việc | Cách làm |
|---|---|
| Giao việc | Console chung > màn hình chính: chọn dự án, viết yêu cầu thô (kèm file) hoặc nhập mã issue có sẵn. Hoặc gắn nhãn `aipf` cho issue trong Jira |
| Thêm người | `AIPF_ENV=console … console-user create EMAIL --out FILE`, rồi `AIPF_ENV=<dự án> … console-user member EMAIL --group …` cho từng dự án người đó được vào |
| Theo dõi | Console, hoặc `aipf.sh status`, `sessions`, `logs` |
| Agent hỏi | Trả lời trên console, hoặc `aipf.sh answer` |
| Duyệt code | Console, sau khi CI qua. Duyệt rồi AIPF mới merge |
| Xem các file agent để lại | Trang của run, cạnh PR (ví dụ ảnh preview font của `open-font`) |
| UAT | Trang của run > link staging và hướng dẫn test; chọn approve, fix hoặc revert. Link hết hạn sau 12 giờ thì lấy link mới trên trang |
| Lên production | Trang của run đã xong > "Deploy to production" (admin). Hoặc chạy workflow bằng tay trên GitHub |
| Dừng khẩn | `aipf.sh pause`, chạy lại bằng `resume`; làm lại một việc bằng `reset` |
| Đổi image | `aipf.sh deploy` (cần Docker ở máy) |
| Chi phí | `aipf.sh cost` mỗi tuần, cho từng deployment. OF-1: $0,14 tiền Cloudflare theo giá niêm yết. Số đo cũ của POC: 11 run trong 3 ngày khoảng $0,22; tài khoản trả $5 mỗi tháng cho Workers Paid |
| Gỡ một deployment | `aipf.sh down` |

**Khi hỏng:**

- Deploy staging hỏng: staging tự chạy lại release trước; xem `aipf.sh logs`.
- Run đứng ở "needs a person": issue có nhãn `aipf-needs-person`; đọc phiên cuối trên console rồi `answer` hoặc `reset`.
- Agent báo lỗi đăng nhập: token gói Claude hết hạn, chạy lại `aipf.sh token`.
- Nút "Deploy to production" báo GitHub từ chối: token GitHub của deployment thiếu quyền "Actions: read and write".
- Nút "Deploy to production" báo `main` không fast-forward được: `main` có commit không nằm trên `staging` (ai đó
  push thẳng vào `main`). Merge `main` vào `staging` qua một PR rồi bấm lại.
- Workflow production hỏng: run và issue `[Production]` ghi là hỏng; xem log ở GitHub Actions.
- Phiên agent lỗi 403 "Request not allowed", 0 tool call: xem mục 3 (vùng của container).

## 5. Cloud session của Claude Code (giao việc kiểu trò chuyện)

Đây là "Claude Code on the web" ở claude.ai/code: phiên chạy trên máy ảo của Anthropic và vẫn chạy khi đóng máy.
Nó khác tính năng Remote Control (`claude remote-control`), vốn chạy Claude trên máy của mình và chỉ dùng trình
duyệt hay điện thoại làm cửa sổ.

Cài một lần:

1. Vào claude.ai/code, đăng nhập và cho phép GitHub.
2. Cài Claude GitHub App cho tài khoản GitHub, chọn hai repo `on-thi-lai-xe` và `open-font`.
3. Dùng environment "Default" (mạng Limited) hoặc tạo environment riêng. Bước cài đặt của repo đặt trong setup
   script của environment (ví dụ `bash .aipf/setup.sh` cho `open-font`, `npm ci` cho `on-thi-lai-xe`).

Điều cần biết:

- Image có sẵn Node.js 22, Python với `uv`, Docker, Chrome for Testing, PostgreSQL 16.
- Phiên push một nhánh rồi mở pull request. Proxy của GitHub không giới hạn nhánh nào được push, nên nên bật
  branch protection cho `main` trên GitHub.
- Không đặt secret trong biến môi trường của environment: ai dùng environment cũng đọc được.
- Phiên không có token Cloudflare. Production vẫn đi qua workflow `deploy.yml`, do người chạy.
- Phiên dùng chung hạn mức của gói Claude với AIPF.
- Việc làm ở đây **không tự vào Jira**. Muốn theo quy định "mỗi việc một issue": bật connector Atlassian của
  claude.ai cho phiên (chưa kiểm là dùng được trong cloud session), hoặc tạo issue trước rồi ghi mã issue vào lời
  giao việc và tên nhánh.
- Phiên không qua CI, staging và bước duyệt của AIPF. Việc cần các bước đó thì giao qua console.

### 5b. Remote Control từ console AIPF (aipf-sdlc `9226ce1`)

Cách thứ hai, cho người quen Claude Code: làm việc trên claude.ai nhưng vẫn theo quy trình của AIPF.

- Form "New run" của console có công tắc **"Work on claude.ai"** (chỉ hiện khi deployment có login, engine là Claude
  Code). Bật lên thì PM và designer bị bỏ chọn, nút thành "Start on claude.ai". Console mở một tab, chờ link phiên
  (thường dưới 1 phút, tối đa 20 phút), rồi chuyển tab sang claude.ai.
- Phiên developer lần 1 chạy `claude remote-control` trong container `SessionRemote` (standard-3, tối đa 8 giờ) của
  AIPF, không phải trên máy người dùng. Agent nhận prompt của developer (làm `CLAUDE.md` của user), MCP server của
  AIPF (Jira, issue theo môi trường), và luật làm việc với người: hỏi trong chat, chỉ làm trên `agent/KEY`, mở PR vào
  `staging`, không merge, không deploy. Git proxy chỉ nhận push vào `agent/KEY`, nên luật nhánh không dựa vào prompt.
- Kết thúc khi người chạy `aipf-done` trong phiên, bấm "End session" trên trang run, 60 phút không hoạt động, hoặc
  hết 8 giờ. Có PR thì run đi tiếp CI, reviewer, staging, tester như thường (các lần sau chạy agent thường). Không có
  PR thì run escalate, nhánh giữ lại.
- AIPF ghi lại: link phiên, số turn, tool call, chi phí ước tính khi đang chạy; transcript, `events.jsonl` và review
  files khi xong, như mọi phiên.
- Login: setup-token không dùng được cho Remote Control, nên cần **một login claude.ai riêng cho AIPF**:
  `providers/cloudflare/aipf.sh remote login` (chạy với `AIPF_ENV=<tên>`) mở Claude Code trong container tạm để
  /login, rồi lưu `.credentials.json` vào secret `CLAUDE_REMOTE_LOGIN` (không in ra). Refresh token chỉ dùng được
  một lần, nên phiên ghi login mới về D1 (mã hoá) và mỗi deployment chỉ chạy một phiên Remote Control một lúc.
  `aipf.sh remote remove` xoá secret.
- Phiên chạy `bypassPermissions` (chủ dự án đã chọn): không hỏi trước mỗi lệnh. Container, git proxy và
  phạm vi của MCP server giới hạn những gì agent sửa được.
- **Rủi ro đã được chủ dự án chấp nhận (2026-11-30):** các giới hạn trên không bảo vệ login. Agent chạy cùng user với
  CLI nên đọc được `.credentials.json` (cả refresh token), và container có internet; một prompt injection (web,
  dependency, nội dung Jira) có thể gửi token ra ngoài. Log và transcript được che token, nhưng việc che không chặn
  được chuyện gửi ra ngoài. Nếu nghi ngờ: đăng xuất login đó ở claude.ai, rồi `aipf.sh remote remove`.
- **Chưa chạy thử trên deployment nào.** Cần login, `aipf.sh deploy`, rồi một run thử.

## 6. Chờ chủ dự án

1. **Token gói Claude và console user cho hai deployment.** Chạy `claude setup-token`, rồi
   `bash environments/poc/finish-app-deployments.sh` trong repo sản phẩm (script hỏi token và email, không lưu
   lại). Mật khẩu tạm và mã TOTP nằm ở `environments/<tên>/console-user.txt`.
2. **Lần deploy production đầu tiên** của mỗi repo: chủ dự án tự bấm. Với `open-font`, workflow deploy `main`
   trên GitHub, không phải thư mục làm việc ở máy.
3. **Cài Claude GitHub App** cho hai repo (mục 5).
4. **Token GitHub riêng cho từng deployment:** fine-grained token cho một repo (contents, pull requests, commit
   statuses, webhooks, Actions: read and write; contents phải có write để tạo nhánh `staging` và đưa nó lên `main`), ghi vào `GITHUB_TOKEN` của `secrets.env`, rồi `aipf.sh deploy`.
5. **Token Cloudflare của production:** đặt ngày hết hạn và bỏ các quyền không cần (chỉ cần Workers Scripts,
   Workers Routes và D1).
6. **Thu hồi Anthropic API key cũ** trong Anthropic Console.
7. **Login claude.ai cho Remote Control** (mục 5b): `AIPF_ENV=open-font providers/cloudflare/aipf.sh remote login`
   rồi `deploy`; tương tự cho `on-thi-lai-xe` nếu muốn. Mỗi deployment một login (refresh token dùng một lần).
8. **Xác nhận hoặc bác hai quyết định mà phiên test đã đưa ra thay chủ dự án** trong run OF-1 ngày 2026-12-16:
   (a) trả lời câu hỏi của developer bằng phương án "A" (mẫu chữ làm tay; điểm compare chỉ để tham khảo);
   (b) yêu cầu bỏ phần sửa `AGENTS.md` khỏi PR 2 và ghi ghi chú vào `README.md`, để PM agent được duyệt.
9. **Quy ước của `open-font` và file được bảo vệ:** repo ghi mỗi họ font vào `AGENTS.md` mục 5. PR nào đụng
   `AGENTS.md` thì luôn chuyển cho người duyệt, kể cả khi `PR_APPROVAL=pm`. Giữ quy ước thì gần như mọi việc về
   font đều cần người duyệt; họ nháp "Cổ Văn" hiện chỉ được ghi ở `README.md`.
10. **Dọn Jira của OF-1:** OF-1 đang ở "Done" (workflow của OF không cho rời "Done") và mang nhãn
    `aipf-needs-person`; OF-2 là ticket `[Dev]` của lần thử đầu, còn "In Progress"; OF-4 `[Staging]` còn
    "In Progress"; OF-3 `[Dev]` đã "Done".
11. **Tester, operator và UAT đã chạy thật ở run OF-5** (2026-12-17). Việc mới tiếp theo dùng để đo flow mới
    (mục 15).
12. **Kiểm lại hai điểm `./font compare`** (0,606 và 0,819) ở máy có ảnh `ref/`.
13. **Ba giá trị mặc định của PR 4 (run OF-5)** trước khi release `staging` → `main`: tên họ font "Thần Nhân", giấy phép
    OFL-1.1, không có ảnh bìa gốc.
14. **Thử console chung:** mở địa chỉ của `aipf-console`, đăng nhập bằng mật khẩu và authenticator của console
    `aipf-of` cũ, rồi giao một việc từ màn hình chính (mục 3, "Một console cho mọi dự án").
15. **Vai trò trong flow:** đã quyết và đã làm (mục 3, "Vai trò và môi trường của run"). Cần một việc mới để đo
    trên run thật.
16. **Ảnh `ref/` của các họ font cũ trên cloud**, đường dẫn Arial của macOS trong ba công cụ, `dnsutils` cho
    `./font audit`, và các lệnh ở máy chưa commit của `open-font`.
17. **Transition trong workflow Jira của OF: đã xong (2026-12-18).** Chủ dự án đồng ý, transition "Reopen" được
    mở rộng qua API để đi từ "Approved", "Done" và "Cancelled" về "Open"; run mới đưa work item Open → In
    Progress. Chưa gặp trên run thật (run OF-14 là work item mới).
18. **Đọc `.aipf/memory/project.md` trên nhánh `staging` của `open-font`:** danh sách việc đã cho phép sẵn và
    việc vẫn của chủ repo được viết từ các chỉ dẫn của chủ dự án; sửa nếu chưa đúng ý.
19. **Đo đợt cải tiến ngày 2026-12-18: đã xong ở run OF-14** (mục 3, "Run thứ bảy"). Còn lại: bật nút chuông của
    console nếu muốn nhận push notification.
20. **Nguồn tài liệu cho knowledge base của `aipf-of`** (chưa có), và có muốn đúng một session cho cả run hay
    không (hiện mỗi vai trò một session).
21. **Release production** những gì đang ở `staging` của `open-font` (hai họ font của run OF-5 và OF-8, phần làm mịn
    của OF-14, project memory, phần sửa `AGENTS.md`): chủ dự án tự bấm.
22. **Sau run OF-14 (2026-12-18):** (a) đến (d) và phần đo thời gian rollout đã làm và đã deploy (mục 3, "Đợt sửa
    sau run thứ bảy"); cần một run mới để đo. (e) đã quyết: PM agent duyệt mọi PR (`PERSON_REVIEWS=none`); (f) đã quyết: ảnh `ref/` nằm trong repository,
    sáu mẫu làm trên cloud vẫn chưa có ảnh.
23. **Run đầu tiên trên OpenCode qua OpenRouter** (mục 3, "Ba quyết định ngày 2026-12-18 và lựa chọn harness"): key
    đã lưu trên cả hai Worker và engine `opencode` đã được cho phép ở cả hai dự án (2026-12-18, làm theo yêu cầu của
    chủ dự án; gỡ bằng `openrouter-key remove` và `engines deny opencode`). Còn lại của chủ dự án: đặt chế độ privacy
    trong tài khoản OpenRouter, rồi chọn harness ở màn hình giao việc.
    Với `open-font` cần quyết trước việc ảnh `ref/` có được tới model đọc ảnh hay không.
    **Đã chạy: run OF-17 (2026-12-19)**, chủ dự án tự giao (mục 3, "Run thứ tám"). Còn lại: đối chiếu hoá đơn
    OpenRouter với 8,61 USD mà CLI tính.
24. **`PERSON_REVIEWS=none` ở cả hai dự án:** xem lại nếu muốn người vẫn đọc PR đụng CI, `.aipf/`, chỉ dẫn của
    agent hoặc dependency (đổi một dòng trong `settings.env`, rồi deploy).
25. **OF-17 đã lên staging và qua UAT (2026-12-19, mục 3, "Run thứ chín"):** Jira OF-17 ở "Approved", ticket Dev
    OF-18 và Staging OF-20 đã Done. Chờ chủ dự án: ghi chú UAT về các góc chữ (cần một work item mới nếu muốn làm
    tiếp), tên chính thức của họ chữ, và release production. Developer agent của run trước có đề xuất OF-19, và PM
    agent có một đề xuất cho project memory: chờ chủ dự án đọc.
    Các phát hiện của run này đã được xử lý trong sản phẩm (mục 3, "Sửa sau run thứ chín"). Chủ dự án đã chọn (2026-12-19):
    workflow Jira của OTLX đổi giống OF ("Reopen" đi từ Under Review, Approved, Done, Cancelled), và build tăng
    dần trong công cụ của open-font, giao thành work item OF-21 qua CLI. Build tăng dần giúp phiên developer và
    CI; rollout trên container Staging mới khởi động vẫn dựng đầy đủ, vì ở đó chưa có kết quả nào để dùng lại.
26. **Ngưỡng của PM watch:** 15 USD và 180 phút cho mỗi run là mặc định của platform; đổi bằng `RUN_WATCH_COST_USD`
    và `RUN_WATCH_MINUTES` trong `settings.env` của từng dự án, rồi deploy.
27. **UAT của OF-21 và OF-24 (2026-12-19, mục 3):** cả hai đang ở staging và chờ chủ dự án nghiệm thu trên console.
    OF-24 đứng trên mã của OF-21, nên Revert OF-21 thì OF-24 phải làm lại. Developer agent của hai dự án đang chạy
    `claude-opus-5-5`; đổi lại bằng `providers/cloudflare/aipf.sh agents developer claude-sonnet-5-5`.
28. **Sau đợt 2026-12-20 (mục 3, "Sáu nâng cấp và năm thử nghiệm"):** UAT của OTLX-21 đã approve theo lời chủ dự
    án (2026-12-20); còn lại: quyết định `.github/workflows/` có thuộc về người duyệt không (`RISK_PATHS`, hoặc mặc định của sản
    phẩm); release production cho các thay đổi đang chờ trên `staging`; 1199 link tới ảnh scan chưa từng có trong
    repo on-thi-lai-xe; có thêm schedule đêm đọc thông báo vá bảo mật không; bật branch protection cho `main` và `staging` của hai repo; xác nhận hai điểm readiness
    (`aipf.sh readiness confirm staging-data|product-owner`); nhập baseline trước AIPF (`aipf.sh baseline`); quyết
    định có đưa các role về `claude-sonnet-5-5` không; và schedule chạy đêm `c133cf7b` trên `aipf-otlx` (tắt bằng
    `aipf schedule off c133cf7b --project aipf-otlx`).
29. **Sau đợt Continuous Maintenance (2026-12-20, mục 3):** bốn UAT (OTLX-27, OF-36, OF-39, OTLX-31) đã được agent
    vận hành approve theo lời chủ dự án. Còn lại: release lên production những gì đang chờ trên `staging`; quyết
    định các bản vá cần major mới của on-thi-lai-xe (`vite` 6, `react-router` 7, `wrangler` với `miniflare` 5, `tsx`
    với `esbuild` 0.25) có thành work item không; làm gì với các phát hiện của Semgrep (57 ở open-font, 115 ở
    on-thi-lai-xe); bật cảnh báo vulnerability của nơi giữ code; chọn các lịch khác muốn thêm; có sửa platform để
    bước acceptance review đọc được mô tả của pull request không; và có đổi cách xếp risk class theo tên file không.
