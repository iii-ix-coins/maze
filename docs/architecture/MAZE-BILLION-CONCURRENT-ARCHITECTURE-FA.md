# معماری هدف MAZE برای یک میلیارد اتصال هم‌زمان

**نوع سند:** طرح معماری هدف و نقشه مهاجرت؛ نه ادعای پیاده‌سازی  
**نسخه مبنا:** `oo-maze-720.zip`  
**تصمیم‌های محصول:** یک میلیارد اتصال هم‌زمان، Treasury ترکیبی On-chain/Off-chain، آرشیو Replay و ویدئو.

---

## ۱. تصمیم معماری در یک نگاه

MAZE باید به‌صورت یک پلتفرم جهانی و منطقه‌ای طراحی شود. مدل اصلی پیشنهادی **Global Cell-Based Architecture** است: کاربران از نزدیک‌ترین Edge وارد می‌شوند، اتصال آن‌ها به یک Gateway منطقه‌ای می‌رود و هر بازی زنده یک مالک اجرایی مشخص در یک Cell دارد.

اصل مهم: یک میلیارد اتصال هم‌زمان یک هدف ظرفیت بسیار بزرگ است، نه نتیجهٔ انتخاب چند دیتابیس. این عدد باید با تعریف دقیق انواع اتصال، نرخ پیام، نرخ اتصال مجدد، اندازهٔ پیام، تأخیر قابل‌قبول و هزینهٔ شبکه اعتبارسنجی شود.

این سند «یک میلیارد اتصال WebSocket باز در یک لحظه» را فرض می‌کند؛ نه یک میلیارد کاربر ثبت‌نام‌شده یا یک میلیارد بازیکن فعال.

## ۲. شواهد مستقیم از سورس `oo-maze-720`

موارد زیر در ZIP بررسی‌شده وجود دارند:

- `shared/identity/identity-store.js`: هویت کاربران با SQLite و `better-sqlite3` ذخیره می‌شود. جداول فعلی: `identity_users`، `identity_wallets`، `identity_challenges` و `identity_sessions`. مسیر پیش‌فرض `shared/data/identity.sqlite3` است و `IDENTITY_DB_PATH` می‌تواند آن را تغییر دهد. حالت WAL و `synchronous=FULL` فعال‌اند.
- `engines/pclqch-engine/lib/db.js`: تاریخچه قیمت در `engines/pclqch-engine/data/prices.db` و جدول `prices` ذخیره می‌شود. داده‌های قدیمی‌تر از ۱۵ روز پاک می‌شوند.
- `engines/pclqch-engine/jupiter-market-runner.js`: دیتابیس اختیاری بازار Jupiter در `engines/pclqch-engine/data/jupiter-market.db` ساخته می‌شود؛ نگهداری تاریخچه به‌طور پیش‌فرض ۳۰ روز است. فعال بودن واقعی آن در Railway از روی ZIP قابل تشخیص نیست.
- `shared/state/price-state.json` و `shared/state/jupiter-market-state.json`: وضعیت آخرین قیمت/بازار در فایل JSON محلی نگهداری می‌شود.
- `engines/maze-server/src/state.ts`: وضعیت اتصال‌ها، اتاق‌ها، کد اتاق، تماشاچی‌ها و نتایج اخیر در `Map` و `Set` حافظه همان Process ذخیره می‌شود.
- `engines/maze-server/src/config.ts`: سقف پیش‌فرض ۲٬۰۰۰ اتصال در هر Process، ۱۰۰ اتصال برای هر IP، ۴۰۰ اتاق، حداکثر ۳۰۰ تماشاچی در هر اتاق، Ping هر ۲۵ ثانیه و Tick پیش‌نمایش لابی هر ۲۵۰ میلی‌ثانیه است. نتایج اخیر به ۱۲ مورد و ۹۰ ثانیه محدودند و نگهداری اتاق تمام‌شده به‌طور پیش‌فرض ۳ دقیقه است.
- `engines/maze-server/src/messaging.ts`: پیام‌های بازیکنان و تماشاچیان با پیمایش اعضای همان اتاق در همان Process ارسال می‌شوند. برای اتاق‌های بزرگ بخشی از به‌روزرسانی‌ها تجمیع می‌شوند، اما Fanout هنوز توزیع‌شده نیست.
- `engines/maze-server/src/race.ts`: وضعیت مسابقه را در زمان اجرا مدیریت می‌کند، اما آرشیو دائمی Replay نمی‌سازد.
- `start.js`: وب‌سرور و PCLQCH را به‌عنوان Processهای جدا اجرا می‌کند؛ اجرای Jupiter Market مشروط است. Maze Multiplayer از مسیر جداگانهٔ `start:maze-server` اجرا می‌شود.
- `ecosystem.maze.config.cjs`: تنظیم فعلی Maze Server یک نمونهٔ PM2 در حالت `fork` و حد حافظهٔ Restart برابر ۵۱۲MB است.
- `package.json`: وابستگی `better-sqlite3` و `ws` وجود دارد؛ در این نسخه وابستگی عملیاتی PostgreSQL، Redis، Kafka یا S3 SDK وجود ندارد.

پس ZIP فعلی نقطهٔ شروع محصول است، نه یک Runtime توزیع‌شدهٔ آماده برای میلیارد اتصال.

## ۳. واقعیت ظرفیت یک میلیارد اتصال

با Heartbeat فعلی ۲۵ ثانیه:

`1,000,000,000 / 25 = 40,000,000`

یعنی در صورت باز بودن یک میلیارد اتصال، حدود ۴۰ میلیون Ping در ثانیه و تقریباً همین تعداد Pong در پاسخ خواهیم داشت؛ قبل از درنظرگرفتن پیام‌های بازی، تماشا، TLS و سربار شبکه.

سقف فعلی ۲٬۰۰۰ اتصال، یک Limit تنظیمی برای هر Process است، نه یک Benchmark ظرفیت. تقسیم یک میلیارد بر ۲٬۰۰۰ عدد ۵۰۰٬۰۰۰ معادل ظرفیت تنظیمی Process فعلی می‌دهد؛ این فقط شکاف معماری را نشان می‌دهد و تعداد سرور پیشنهادی نیست.

مثال صرفاً محاسباتی:

- اگر هر اتصال فقط یک پیام خروجی ۱۰۰ بایتی در ثانیه دریافت کند، Payload خروجی حدود ۱۰۰GB/s یا ۸۰۰Gbit/s خواهد بود.
- اگر نرخ به چهار پیام مشابه در ثانیه برسد، Payload به حدود ۴۰۰GB/s یا ۳٫۲Tbit/s می‌رسد.

این محاسبات سربار TLS، TCP، بازپخش، پیام ورودی، جهش‌های ترافیک و Fanout اتاق‌های محبوب را شامل نمی‌شوند.

**نتیجه:** باید اتصال باز، بازیکن فعال، تماشاچی، کاربر در حال مرور Feed و کاربر Idle به‌عنوان Workloadهای مجزا مدل شوند.

## ۴. معماری کلان هدف: Edge + Regional Cells

### لایه جهانی Edge

- DNS و مسیریابی جهانی بر اساس سلامت و منطقه؛
- CDN برای Assetها، تصویرها و ویدئوها؛
- WAF، حفاظت DDoS و TLS؛
- Rate Limit و Quota بر اساس IP، حساب، دستگاه و ریسک؛
- هدایت WebSocket به Gateway منطقه‌ای سالم.

### لایه منطقه‌ای

هر Region چند Cell مستقل دارد. Cell واحد محدودکنندهٔ خرابی و ظرفیت است، نه صرفاً یک Replica از برنامه.

هر Cell شامل این اجزا است:

1. **WebSocket Gateway:** پذیرش اتصال، احراز هویت، Track و مسیریابی؛ مالک Simulation بازی نیست.
2. **Connection Directory:** نگاشت کاربر/اتصال به Gateway و Region.
3. **Room Coordinator:** تعیین مالک هر Room و مدیریت Lease.
4. **Game Workers:** اجرای وضعیت authoritative بازی‌های متعلق به آن Worker.
5. **Spectator Fanout:** توزیع Snapshotهای فشرده برای تماشاچیان منطقه.
6. **Regional Cache/KV:** Presence، Rate Limit، داده کوتاه‌عمر و Cache مسیریابی.
7. **Event Consumers:** ساخت Feed، Replay، اعلان و Read Modelهای منطقه‌ای.

### مالکیت Room و جلوگیری از Split-Brain

هر Game Session یک Home Region و در هر لحظه فقط یک Worker مالک دارد. مالکیت با Lease و `fencing_token` افزایشی کنترل می‌شود. Worker قدیمی پس از انقضای Lease اجازه نوشتن ندارد؛ Worker جدید باید Token بزرگ‌تری داشته باشد.

در خرابی Worker:

1. مسیر پیام‌های جدید از مالک قبلی قطع می‌شود.
2. مالک جدید Lease با Token بزرگ‌تر می‌گیرد.
3. آخرین Checkpoint معتبر بارگذاری می‌شود.
4. Eventهای پایدار بعد از Checkpoint دوباره اعمال می‌شوند.
5. کاربران Reconnect یا Resume می‌کنند.
6. Directory مالک و نسخه جدید را منتشر می‌کند.

Redis می‌تواند Cache رجیستری و Presence باشد، اما نباید بدون تضمین‌های صریح تراکنشی، مرجع نهایی مالکیت یا دفترکل مالی شود. برای مالکیت باید از سازوکار Conditional Write و Lease معتبر استفاده شود.

### Fanout تماشاچیان

Game Worker به‌جای ارسال یک‌به‌یک Snapshot به تمام تماشاچیان جهانی، یک Snapshot نسخه‌بندی‌شده به Fanout منطقه می‌دهد. Fanout منطقه‌ای آن را بین اتصال‌های محلی پخش می‌کند. تماشاچیان Regionهای دیگر از Relay منطقه‌ای داده می‌گیرند.

ویدئوی ضبط‌شده اصلاً از Game Worker پخش نمی‌شود؛ از Object Storage و CDN تحویل داده می‌شود.

## ۵. مرزبندی سرویس‌ها و مالکیت داده

این‌ها مرزهای منطقی (Bounded Context) هستند؛ به معنی ۱۴ Microservice مستقل از روز اول نیستند.

| حوزه | مسئولیت و داده مالکیتی |
|---|---|
| Identity & Account | شناسه کاربر، Wallet، Session، Device، Recovery و Audit امنیتی |
| Social Graph | Follow، Block، رابطه‌ها و حریم خصوصی |
| Content | پست، چند نویسنده، Comment، Save و وضعیت Moderation |
| Feed & Discovery | فید رتبه‌بندی‌شده، پیشنهاد محتوا و Read Model |
| Media | متادیتای فایل، مجوز دسترسی، وضعیت پردازش و نسخه‌ها |
| Game Catalog | Game Session، شرکت‌کنندگان، قوانین، نتیجه و مالکیت بازی |
| Game Gateway | اتصال‌های WebSocket و مسیریابی پیام |
| Room Coordination | مالک Room، Lease، Fencing Token و Directory |
| Game Runtime | Simulation و وضعیت زنده بازی |
| Spectator | Session تماشا، Watch Time و Anti-Abuse |
| Replay | Eventهای مرتب، Checkpoint، نسخه Engine و آرشیو Replay |
| Video | فایل اصلی، Transcode، HLS/DASH و Thumbnail |
| Treasury | Ledger، Position، Deposit، Withdrawal، Payout و Audit مالی |
| Chain Indexer | Signature، Slot، Finality و شواهد تطبیق |
| PCLQCH / Market | دریافت قیمت، تاریخچه بازار و آخرین Snapshot |
| Notification / Search / Analytics | مصرف‌کننده‌های Event و Read Modelهای مستقل |

هر حوزه باید یک مرجع اصلی برای نوشتن داده‌های Canonical داشته باشد. بقیه سرویس‌ها از API، Event یا Read Model استفاده می‌کنند؛ چند سرویس نباید یک جدول اصلی را مستقل از هم تغییر دهند.

## ۶. راهبرد PostgreSQL و تعداد کلاسترها

پنج حوزهٔ منطقی داده به معنی پنج کلاستر PostgreSQL فیزیکی از روز اول نیست.

### شروع و اولین Production

- **یک Managed PostgreSQL HA** برای Identity، Social، Content و Game Catalog؛ با Schema، Role، Migration و Repository جدا.
- **کلاستر دوم Treasury پیش از Mainnet/دارایی واقعی.** در دوره Mock/Testnet می‌توان دیتابیس/Role منطقی جدا داشت، اما مسیر نوشتن و Credentialهای مالی Production باید ایزوله باشند.
- یک پلتفرم Object Storage با Bucketهای مجزا.
- یک Managed Redis/KV زمانی که اتصال چند Process و هماهنگی چند نمونه لازم شود.
- Kafka و ClickHouse را صرفاً برای بزرگ‌نمایی معماری از روز اول نصب نمی‌کنیم. هنگام ساخت Replay پایدار، یک سرویس Streaming/Queue مدیریت‌شده وارد می‌شود؛ با رشد Throughput می‌توان به Kafka/Redpanda مهاجرت کرد.

### هدف جهانی

داده‌ها به Fleetهای مستقل و Shardشده تکامل می‌یابند:

1. Identity/Account Shards؛
2. Social/Content Shards و Feed Read Models؛
3. Game Catalog/Metadata Shards؛
4. Treasury Ledger Shards با مالکیت سخت‌گیرانه حساب/صندوق؛
5. Chain Indexing و Reconciliation Store؛ ممکن است وضعیت عملیاتی در PostgreSQL و تاریخچه حجیم در ClickHouse/Object Archive باشد.

تعداد فیزیکی کلاسترها، Shard Groupها و Replicaها را در این مرحله ثابت نمی‌کنیم؛ بر اساس QPS، رشد ذخیره‌سازی، Hot Key، SLO، RPO/RTO و توزیع جغرافیایی تعیین می‌شوند.

### کلیدهای توزیع اولیه برای ارزیابی

- داده‌های متعلق به کاربر: `user_id` یا Hash پایدار آن؛
- Game Metadata و Event: `game_id`؛
- Feed: Read Model جداگانه، چون فقط `user_id` تمام مسئله Fanout کاربران بسیار محبوب را حل نمی‌کند؛
- Treasury: `ledger_account_id` یا `fund_id` با یک مرجع نوشتن مشخص؛
- Chain Events: `(chain_id, signature)` برای Idempotency و Partition زمانی/Slot برای تاریخچه.

Partitioning داخلی PostgreSQL برای جدول‌های حجیم و زمان‌محور قابل استفاده است. Sharding توزیع‌شده باید فقط پس از بررسی الگوی Query و انتخاب کلیدی که داده‌های موردنیاز Join را کنار هم نگه دارد انجام شود. Join میان Shardها و تراکنش جهانی هزینه‌بر است.

## ۷. Redis، Event Streaming، ClickHouse و Object Storage

### Redis / KV

کاربردها: Presence، Cache، Rate Limit، Sessionهای کوتاه‌عمر، Leaderboard موقت، Room Discovery و Route Hint.

در مقیاس زیاد، ظرفیت Presence/Connection را از Cache عمومی جدا می‌کنیم. حذف Cache نباید باعث از دست رفتن Ledger یا نتیجه نهایی بازی شود.

### Event Streaming

Topicهای منطقی پیشنهادی:

- `game.events` با کلید `game_id` برای ترتیب رویدادهای هر بازی؛
- `social.events` برای ساخت Feed و تعاملات؛
- `media.jobs` برای Transcode و Moderation؛
- `spectator.events` برای Watch Session و امتیاز؛
- `treasury.events` برای Audit و مصرف‌کنندگان مالی، با ACL و ایزوله‌سازی جدا.

ترتیب Kafka در سطح Partition تضمین می‌شود، نه کل Topic. Consumer Groupها پردازش موازی می‌دهند، اما تعداد Partition و کلید هر Event باید آگاهانه انتخاب شود.

برای انتشار Event ناشی از تراکنش SQL از **Transactional Outbox** استفاده می‌کنیم. Consumerها Idempotent هستند و Retry/DLQ دارند. Event Bus جایگزین Ledger مالی نیست.

### ClickHouse

برای تحلیل حجم بالا: View، Watch Time، Engagement، آمار بازی، Market History و گزارش رفتار کاربران. Queryهای تحلیلی سنگین نباید روی OLTP اصلی اجرا شوند.

### Object Storage

Bucketهای منطقی:

- `maze-user-media`
- `maze-video-originals`
- `maze-video-transcoded`
- `maze-replay-archives`
- `maze-game-checkpoints`

فایل‌ها به‌صورت Private پیش‌فرض، با Signed URL، Checksum، Multipart Upload برای فایل‌های بزرگ، Moderation، Lifecycle Policy و CDN مدیریت می‌شوند. Object Key باید نسخه‌دار/Immutable باشد؛ مالکیت و متادیتا در PostgreSQL می‌ماند.

## ۸. آرشیو Replay و Video

### Replay قطعی و قابل بازسازی

برای هر بازی نگه می‌داریم:

- `game_id`، نسخه Engine و نسخه Schema/Protocol؛
- Maze Seed و پیکربندی Immutable؛
- شناسه بازیکنان و نقش‌ها؛
- Eventهای Server-authoritative با `sequence_number` مستقل برای هر بازی؛
- Checkpointها و نتیجه نهایی؛
- مالکیت و مجوز مشاهده.

Replay Recorder جریان پایدار Eventها را مصرف می‌کند، پیوستگی شماره‌ها را کنترل می‌کند، Chunkهای فشرده و Checkpoint را در Object Storage می‌نویسد و سپس آرشیو را در Catalog کامل اعلام می‌کند.

Replay نباید فقط بر Eventهای ارسالی کلاینت تکیه کند. سرور باید فرمان‌های پذیرفته‌شده را اعتبارسنجی و Event Canonical بازی را منتشر کند.

### Video

مرورگر با URL امضاشده مستقیماً به Object Storage Upload می‌کند. Workerهای Media فایل اصلی را به HLS/DASH/CMAF تبدیل می‌کنند، Thumbnail/Preview می‌سازند و از Moderation عبور می‌دهند. Express نباید فایل‌های حجیم را Proxy کند.

Live کم‌تأخیر و Video Archive دو مسیر تحویل متفاوت‌اند. WebRTC/LL-HLS/HLS بر اساس تأخیر مطلوب و تعداد مخاطب انتخاب می‌شود؛ برای تماشاگران Passive بسیار زیاد، CDN Fanout معمولاً مناسب‌تر از ارسال از Game Worker است.

## ۹. معماری Hybrid Treasury

Treasury یک Bounded Context مستقل با دیتابیس Production ایزوله و مالکیت نوشتن مشخص است.

### On-chain

- قرارداد/Program برای نگهداری دارایی، سپرده، برداشت و تسویه؛
- قراردادهای ممیزی‌شده و کنترل عملیاتی با Multisig/MPC یا HSM؛
- Chain Indexer با Signature، Slot و Confirmation/Finality؛
- وضعیت‌های مشخص: submitted، processed، confirmed، finalized، failed، expired و reconciled.

### Off-chain

- دفترکل دوطرفه؛
- Position کاربران و مشارکت صندوق؛
- Snapshot شرایط هر Campaign (مدت ۱ تا ۱۶۸ ساعت و شرایط ثابت‌شده زمان ایجاد)؛
- Deposit، Withdrawal، Payout و Fee؛
- Idempotency Key و Audit Event تغییرناپذیر؛
- Reconciliation بین دفترکل و شواهد Finalized روی زنجیره.

بین PostgreSQL و Blockchain تراکنش ACID واحد وجود ندارد. از Saga/State Machine، Transactional Outbox، Idempotent Command و ثبت اصلاحیه/Reverse Entry استفاده می‌کنیم. Ledger Entry ثبت‌شده و تأییدشده ویرایش یا حذف نمی‌شود.

Blockchain مرجع حرکت واقعی دارایی On-chain است. دفترکل داخلی نمایش حسابداری پلتفرم را نگه می‌دارد و باید با دارایی/قرارداد تطبیق شود؛ نباید موجودی یا پشتوانه ساختگی بسازد.

## ۱۰. Social Feed و پست چندنویسنده

`GameSession` و `SocialPost` دو موجودیت مستقل‌اند:

- GameSession رکورد Canonical بازی است.
- SocialPost نحوه انتشار اجتماعی بازی را کنترل می‌کند.

یک پست می‌تواند از طریق `post_authors` چند نویسنده داشته باشد؛ نتیجه بازی برای هر نویسنده کپی نمی‌شود.

برای Feed از مدل ترکیبی استفاده می‌شود:

- Fanout-on-Write برای حساب‌های عادی؛
- Fanout-on-Read یا Fanout محدود برای حساب‌های بسیار پرمخاطب؛
- Cache صفحه‌های Feed و Metadata رسانه؛
- شمارنده‌های مشتق‌شده برای View/Like همراه با رکورد Canonical و Anti-Abuse؛
- Read Model منطقه‌ای برای Ranking.

## ۱۱. پلتفرم اجرا: Railway و مقصد جهانی

### دوره انتقال

GitHub برای Source Control می‌ماند و Railway می‌تواند Runtime فعلی را نگه دارد. هر State مهم باید به Managed Store یا Volume مناسب منتقل شود. Railway Volume راه‌حل موقت برای SQLite تک‌نمونه‌ای است، نه معماری نهایی میلیارد اتصال.

### پشته مرجع جهانی

AWS یک گزینه مرجع است، نه الزام دائمی:

| نیاز | گزینه AWS |
|---|---|
| DNS/Edge | Route 53 / Global Accelerator |
| CDN | CloudFront |
| WAF/DDoS | AWS WAF / Shield |
| اجرای سرویس | EKS یا ECS |
| SQL | Aurora/RDS PostgreSQL و/یا Shard Groupهای PostgreSQL |
| فایل | S3 |
| Cache/KV | ElastiCache یا KV مدیریت‌شده با تضمین‌های روشن |
| Event Streaming | MSK/Kafka یا معادل مدیریت‌شده |
| کلید/راز | KMS و طراحی HSM/MPC |
| مشاهده‌پذیری | OpenTelemetry-compatible Metrics/Logs/Traces |

API Gateway WebSocket را نباید بدون بررسی به‌عنوان تنها Gateway یک میلیارد اتصال فرض کرد. سهمیه پیش‌فرض مستندشده شامل ۵۰۰ اتصال جدید در ثانیه در هر Account/Region و حداکثر عمر اتصال ۲ ساعت است؛ بعضی سهمیه‌ها قابل افزایش‌اند. اگر همه اتصال‌ها به‌علت سقف دو ساعته نیازمند جایگزینی شوند، برای یک میلیارد اتصال به‌طور متوسط حدود ۱۳۸٬۸۸۹ اتصال جدید در ثانیه در سطح جهان نیاز است. بنابراین باید Gateway اختصاصی منطقه‌ای یا ارائه‌دهنده تخصصی را Benchmark کنیم.

## ۱۲. نقشه مهاجرت از `oo-maze-720`

### فاز صفر — قراردادها و Baseline

- ثبت Fixtureهای HTTP API و WebSocket Protocol v2؛
- Golden Tests برای Room lifecycle، Move، Spectator، Disconnect/Reconnect و Shutdown؛
- Benchmark اولیه CPU/RAM، تعداد Socket، نرخ پیام، اندازه Payload، Latency و GC؛
- تعیین SLO/RPO/RTO و طبقه‌بندی داده.

### فاز یک — Adapterهای ذخیره‌سازی و PostgreSQL

- ایجاد Repository Interface؛ کد دامنه و React مستقیماً SQLite را باز نکنند؛
- Migration برای Identity، Social/Content، Game Metadata و Schema مالی؛
- انتقال `identity.sqlite3` با حفظ User ID، Wallet، Challenge، Token Hash، انقضا و Revocation؛
- Connection Pooling، Secret Management، PITR و تمرین Restore؛
- نگه‌داشتن Backup و مسیر Rollback از SQLite تا پایان اعتبارسنجی.

### فاز دو — Media Foundation

- ساخت Bucket خصوصی و Signed Upload/Download؛
- ثبت Metadata، Checksum، Moderation و وضعیت پردازش؛
- انتقال تصاویر/فایل‌ها به Object Storage.

### فاز سه — Game Session و Replay دائمی

- `game_id`، نسخه Engine، نسخه Event Schema و مدل Participant؛
- ذخیره Eventهای Canonical سرور در Stream/Outbox مرتب؛
- Checkpoint و تست بازیابی؛
- ثبت نتیجه و Metadata آرشیو؛
- اجرای اولیه می‌تواند هنوز از Worker حافظه‌ای استفاده کند، اما تاریخچه دیگر موقتی نمی‌ماند.

### فاز چهار — Video و Spectator Fanout

- Upload، Transcode، Moderation، HLS/DASH و CDN؛
- جداسازی Live Snapshot از Video؛
- Watch Session و Anti-Abuse؛
- انتقال تماشاگران به Regional Fanout.

### فاز پنج — Treasury Testnet و سپس ایزوله‌سازی Production

- ابتدا Ledger دوطرفه و Journal؛
- سپس Contract Adapter، Chain Indexer و Finality State Machine؛
- تست Reconciliation و سناریوهای خطا؛
- کلاستر مالی و Key Management ایزوله پیش از Mainnet/دارایی واقعی؛
- ممیزی مستقل Contract و امنیت.

### فاز شش — Distributed Maze Runtime

- جداسازی WebSocket Gateway از Game Worker؛
- Room Coordinator، Connection Directory، Lease و Fencing؛
- Regional Cell و Room Migration کنترل‌شده؛
- حفظ Protocol v2 از طریق Adapter تا زمان تست نسخه جدید؛
- Graceful Drain، Reconnect، Worker Failover و بازیابی از Replay.

### فاز هفت — Social Feed جهانی

- Follower Graph، پست چندنویسنده، Comment، Like، Save و Feed Projection؛
- Fanout ترکیبی؛
- Cache منطقه‌ای، Search، Moderation و Notification؛
- انتقال Analytics به ClickHouse وقتی بار واقعی آن را توجیه کند.

### فاز هشت — گسترش Region و اثبات مقیاس

- افزودن Region/Cell بر اساس جغرافیا و Data Residency؛
- Sharding پس از اندازه‌گیری Hot Key و Query Plan؛
- تست Connection Churn، Heartbeat، Fanout، Room Density، Egress رسانه، Replay Throughput، Reconciliation مالی و خرابی Region؛
- محاسبه هزینه به‌ازای میلیون Connection-Hours، میلیون Game Events و TB تحویل محتوا.

## ۱۳. معیارهای پذیرش هر فاز

- شمارش رکورد، Checksum و کنترل روابط در Migration؛
- Restore واقعی از Backup، نه فقط موفقیت Job پشتیبان‌گیری؛
- جلوگیری از ثبت دوباره Ledger هنگام Retry؛
- Replay deterministic و سازگاری نسخه Engine؛
- تست Lease/Fencing هنگام Crash و Network Partition؛
- WebSocket Soak Test و Reconnect Storm؛
- تست Fanout با Client کند و Backpressure؛
- تست صحت Upload و مجوز CDN؛
- Failover منطقه‌ای با RPO/RTO مشخص؛
- داشبورد SLO و Runbook عملیاتی.

## ۱۴. اصلاح چند برداشت معماری رایج

- پنج حوزه منطقی داده الزاماً پنج کلاستر فیزیکی در شروع نیست.
- Kafka، ClickHouse، Search و تعداد زیادی Microservice را فقط برای بزرگ دیده شدن معماری از روز اول نمی‌سازیم.
- یک دیتابیس جهانی Multi-Writer را فرض نمی‌کنیم؛ حساب و Treasury به مالکیت نوشتن و قواعد سازگاری روشن نیاز دارند.
- Redis دفترکل مالی یا آرشیو دائمی Replay نیست.
- Object Storage فایل را نگه می‌دارد؛ PostgreSQL مالکیت و Metadata را نگه می‌دارد.
- Replay و Video دو محصول با هزینه، Retention و روش پخش متفاوت‌اند.
- یک میلیارد اتصال باز به معنی یک میلیارد بازیکن فعال نیست.

## ۱۵. مواردی که قبل از ظرفیت‌سنجی باید نهایی شوند

1. سهم اتصال‌های Idle، مرور Feed، تماشاچی و بازیکن فعال؛
2. نرخ متوسط و Peak پیام در ثانیه برای هر دسته؛
3. اندازه Payload و نرخ Fanout بازی‌های پرمخاطب؛
4. پراکندگی جغرافیایی و الزام Data Residency؛
5. مدل Custody، دارایی‌ها، شبکه‌ها و حوزه‌های قضایی Treasury؛
6. Retention Replay، رضایت ضبط ویدئو، حریم خصوصی و سیاست حذف؛
7. SLO اتصال، تأخیر حرکت بازی، تأخیر تماشا، API p95/p99، RPO و RTO.

## جمع‌بندی

محصول را با قراردادهای پایدار داده و مرزهای دامنه‌ای می‌سازیم؛ Runtime آغازین را کوچک نگه می‌داریم؛ داده‌های مهم را دائمی می‌کنیم؛ سپس با اندازه‌گیری و مهاجرت مرحله‌ای به Cellهای منطقه‌ای، Shardهای دیتابیس، Fanout جهانی و تحویل رسانه در مقیاس بالا می‌رسیم.
