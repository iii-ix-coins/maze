# گزارش پیاده‌سازی زیرساخت پایه MAZE بر مبنای oo-maze-720

## خلاصه

این تغییر، Foundation قابل نگهداری برای معماری هدف MAZE را به سورس اضافه می‌کند. این کار **به معنی راه‌اندازی کامل معماری میلیارد اتصال هم‌زمان نیست**. اتصال واقعی سرویس‌های مدیریت‌شده و Cutover دیتابیس‌ها به زیرساخت خارج از ZIP، نیازمند حساب Cloud، منابع provision شده، Secretها، مهاجرت داده و آزمون عملی است.

## تغییرات اعمال‌شده

### ۱. PostgreSQL Data Foundation

فایل جدید:

`database/migrations/0001_global_data_foundation.sql`

Schemaهای منطقی:

- `identity`: کاربران، کیف پول‌ها، Challengeهای SIWS و Sessionها
- `social`: دنبال‌کردن، مسدودسازی، پست‌ها، نویسندگان مشترک، لایک، کامنت و ذخیره پست
- `media`: متادیتای فایل‌های Object Storage
- `games`: نشست بازی، بازیکنان، نتایج، Replay Manifest و Checkpoint
- `treasury`: صندوق، Campaignهای ۱ تا ۱۶۸ ساعت، Position، عملیات مالی، دفترکل و Audit Event
- `chain`: تراکنش‌های مشاهده‌شده و Cursorهای Indexer
- `market`: آخرین Snapshot بازار؛ Tickهای پرتعداد برای ClickHouse در نظر گرفته شده‌اند
- `platform`: Schema Migration، Outbox و Idempotency Key

نکات مالی در Migration:

- مبلغ‌ها با `numeric(38,18)` ذخیره می‌شوند، نه Float.
- تراکنش Posted باید برای هر دارایی Debit و Credit متوازن داشته باشد.
- دفترکل Posted قابل ویرایش یا حذف نیست.
- بازکردن مجدد تراکنش Posted ممنوع است؛ اصلاح باید با Reversal جدید انجام شود.
- این Schema جایگزین ممیزی قرارداد هوشمند، Custody، کنترل کلید و بررسی قانونی نیست.

### ۲. Migration Runner

فایل:

`scripts/run-database-migrations.mjs`

فرمان:

```bash
DB_MIGRATION_DRY_RUN=true npm run db:migrate
npm run db:migrate
```

این Runner به `psql` نیاز دارد، وضعیت نسخه‌های اعمال‌شده را از `platform.schema_migrations` می‌خواند و پس از اجرای موفق، SHA-256 فایل Migration را ثبت می‌کند.

Migration عمداً در `npm start` یا Build خودکار اجرا نمی‌شود.

### ۳. قرارداد رویدادها

فایل‌ها:

- `contracts/events/game-event.v1.schema.json`
- `contracts/events/treasury-event.v1.schema.json`
- `shared/platform/event-envelope.js`
- `shared/platform/events/outbox-repository.js`

ویژگی‌ها:

- Event ID و Schema Version
- Aggregate ID و Sequence مرتب‌شده
- Region و Cell
- Partition Key پایدار برای هر Aggregate
- Idempotency Key اجباری برای رویدادهای Treasury
- درج Outbox با SQL پارامتری
- Claim دسته‌ای با `FOR UPDATE SKIP LOCKED`

Outbox باید در همان تراکنش PostgreSQL که تغییر دامنه‌ای را ثبت می‌کند درج شود. Publisher و Consumer واقعی Kafka هنوز به پروژه متصل نشده‌اند.

### ۴. مسیرهای ذخیره‌سازی فعلی قابل تنظیم شدند

این تغییر امکان استفاده از یک Railway Persistent Volume در حالت تک‌سرویس/تک‌نمونه را فراهم می‌کند:

| متغیر | مقصد |
|---|---|
| `IDENTITY_DB_PATH` | SQLite هویت |
| `PCLQCH_DB_PATH` | SQLite تاریخچه قیمت |
| `PRICE_STATE_PATH` | فایل وضعیت قیمت |
| `JUPITER_MARKET_DB_PATH` | SQLite اطلاعات بازار |
| `JUPITER_MARKET_STATE_PATH` | فایل وضعیت بازار |

نمونهٔ مسیرها برای Volume متصل به `/data` در `.env.example` آمده است.

`PRICE_HISTORY_RETENTION_DAYS` نیز برای PCLQCH قابل تنظیم شده و پیش‌فرض ۱۵ روز فعلی را حفظ می‌کند.

### ۵. شفاف‌سازی وضعیت Maze Server

در `engines/maze-server/src/config.ts` و `engines/maze-server/src/http.ts`:

- `regionId`, `cellId` و `instanceId` به Health اضافه شدند.
- Backend واقعی همچنان `process-memory` گزارش می‌شود.
- `multiInstanceReady` عمداً `false` است.
- مقدار env نمی‌تواند به‌تنهایی ادعای وجود Redis/Coordinator واقعی کند.
- هنگام شروع، هشدار می‌دهد که Maze Server فعلی نباید به چند Replica مستقل افزایش یابد.

این تغییر فقط Observability و محافظت در برابر Scale اشتباه است؛ Room Coordinator، Redis Registry یا Shared Game State هنوز پیاده‌سازی نشده‌اند.

## چیزهایی که عمداً هنوز فعال نشده‌اند

- Runtime application هنوز به PostgreSQL متصل نیست؛ Identity، PCLQCH و Jupiter Market همچنان از SQLite استفاده می‌کنند.
- داده‌های SQLite هنوز به PostgreSQL منتقل نشده‌اند.
- Redis، Kafka/Redpanda، ClickHouse و S3/R2 به Runtime وصل نشده‌اند.
- آرشیو Replay و Video pipeline هنوز روی Game Server فعال نشده‌اند.
- Treasury هنوز عملیات سپرده/برداشت یا قرارداد هوشمند اجرایی ندارد.
- Maze Server هنوز State محلی Process دارد و برای Multi-Replica آماده نیست.
- هیچ ظرفیت یک میلیارد اتصال ادعا یا تأیید نشده است.

این محدودیت‌ها در `database/README.md` و `docs/architecture/MAZE-DATA-FOUNDATION-FA.md` نیز ثبت شده‌اند.

## تنظیم Railway برای ادامهٔ اجرای فعلی

اگر فعلاً SQLite حفظ می‌شود، یک Volume روی `/data` متصل کنید و مسیرهای فعلی را به فایل‌هایی زیر همان Volume تغییر دهید. یک SQLite database file را بین چند Replica مستقل به اشتراک نگذارید. Maze Server فعلی نیز باید یک Replica داشته باشد.

توجه: اگر Web/PCLQCH و Maze Server در Railway Services جدا هستند، Volume یک سرویس به سرویس دیگر مشترک نیست. برای اشتراک داده بین سرویس‌ها باید از دیتابیس یا سرویس شبکه‌ای استفاده شود، نه فایل‌سیستم محلی.

## نتایج اعتبارسنجی انجام‌شده

موفق:

- ۷ تست جدید Platform
- Platform Contracts Check
- CSS Duplicate Check
- SVG Theme Check
- Node Syntax Check برای JavaScriptهای تغییرکرده
- TypeScript transpile/syntax برای `config.ts` و `http.ts`
- Migration Dry Run
- بررسی Override مسیرهای Jupiter

محدودیت‌ها:

- `npm run typecheck` اجرا نشد؛ `node_modules` نصب نشده و TypeScript نتوانست `@types/node` و `vite/client` را پیدا کند.
- Build کامل Vite/maze-server انجام نشد.
- `psql` در محیط موجود نبود؛ Migration روی PostgreSQL واقعی اجرا نشده است.
- `npm run check:layout` در یک Assertion موجود مربوط به Access Surface شکست خورد؛ فایل‌های Route/Auth در این تغییر دست‌کاری نشده‌اند.
- به دلیل عدم دسترسی محیط به npm registry، نصب وابستگی جدید انجام نشد؛ این Foundation وابستگی Runtime جدیدی اضافه نمی‌کند.

## مسیر بعدی پیشنهادی

۱. ساخت PostgreSQL Staging و اجرای Migration.
۲. ساخت و تست PostgreSQL Repository Adapter برای Identity.
۳. ساخت Migration/Export قابل اعتبارسنجی برای SQLite فعلی.
۴. پیاده‌سازی Outbox Publisher و Event Consumer.
۵. پیاده‌سازی Media Adapter و Upload امن.
۶. پیاده‌سازی Replay Recorder و سپس Treasury Runtime.
۷. طراحی و پیاده‌سازی Room Coordinator و Shared State پیش از افزایش Replicaها.
