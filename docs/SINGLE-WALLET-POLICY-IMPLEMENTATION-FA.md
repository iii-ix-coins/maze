# سیاست تک‌کیف MAZE — گزارش پیاده‌سازی

## تصمیم محصول

قانون قطعی هویت در MAZE:

**هر آدرس کیف تأییدشده = یک حساب MAZE = یک کاربر = دقیقاً یک کیف متصل به همان حساب.**

دو آدرس متفاوت، حتی اگر در یک مرورگر یا روی یک دستگاه استفاده شوند، دو حساب مستقل MAZE خواهند بود. اتصال یک کیف دوم به حساب موجود، انتقال کیف بین حساب‌ها و تعویض کیف در داخل یک حساب پشتیبانی نمی‌شود.

## تغییرات پیاده‌سازی

### 1. Reown AppKit و Runtime

- حذف فراخوانی‌های `useAppKitConnections` و `useAppKitConnection`.
- حذف هر نوع فهرست اتصال، انتخاب اتصال، `switchConnection` و شناسهٔ Connector از Runtime و UI.
- Runtime فقط آدرس و Provider فعال Solana را ارائه می‌کند.
- قابلیت امضا به آدرس و Provider همان لحظه مقید است؛ اگر آدرس یا Provider قبل از امضا عوض شود، امضا رد می‌شود.
- پیکربندی محلی AppKit دیگر `multiWallet: true` ندارد.
- برنامه فقط نمای `Connect` را باز می‌کند؛ نمای `Account` از UI داخلی Maze حذف شده است.
- گزینهٔ `Wallet` از منوی حساب Maze حذف شده است. منوی حساب فقط Profile و Disconnect / Log out را ارائه می‌کند.
- دکمهٔ `Connect another wallet`، فهرست کیف‌ها و CSS مربوط به انتخاب/افزودن کیف حذف شده‌اند.
- اگر Provider متصل قابلیت امضای موردنیاز Identity را نداشته باشد، Maze اتصال فعلی را مستقیماً قطع می‌کند؛ انتخاب کیف جایگزین باید از مسیر واحد Connect انجام شود.

### 2. محدودیت Reown Cloud

Multiwallet Linking در Reown یک قابلیت Remote است که وضعیت آن در Dashboard پروژه مدیریت می‌شود. در همان Project ID که در `VITE_REOWN_PROJECT_ID` قرار دارد، باید Multiwallet Linking خاموش بماند.

این تنظیم را نمی‌توان با یک CSS یا حذف دکمه جایگزین کرد. کد پروژه عمداً از APIهای Multiwallet استفاده نمی‌کند و در Cloud نیز باید قابلیت خاموش باشد. هنگام خاموش‌بودن قابلیت، AppKit هنگام فعال‌شدن Connector متفاوت، اتصال قبلی را قطع می‌کند.

### 3. Identity و SQLite

در `shared/identity/identity-store.js`:

- `identity_wallets.address` کلید اصلی یکتا و در Schema جدید `NOT NULL` است.
- ایندکس یکتای `identity_wallets(user_id)` اجازه نمی‌دهد یک حساب بیش از یک کیف داشته باشد.
- آدرس خالی با `CHECK` و Trigger رد می‌شود؛ Triggerها برای دیتابیس‌های قدیمی نیز نصب می‌شوند.
- تغییر `address` یا `user_id` رکورد کیف پس از ایجاد، توسط Trigger رد می‌شود.
- هر Session باید همان جفت `user_id + wallet_address` را که در `identity_wallets` ثبت شده دارد؛ Triggerهای Insert و Update این قانون را enforce می‌کنند.
- ورود با آدرس کیف جدید، پس از امضای Challenge مستقل، User ID جدید می‌سازد؛ همان آدرس همیشه همان حساب قبلی را بازیابی می‌کند.

### 4. سازگاری با داده‌های قدیمی

در اولین بازشدن Identity Store، قبل از فعال‌سازی سیاست جدید، داده‌های قبلی بررسی می‌شوند:

- یک حساب با بیش از یک کیف؛
- کیف با آدرس خالی؛
- حساب بدون کیف؛
- کیف بدون حساب معتبر؛
- Session که آدرس کیف آن متعلق به همان حساب نیست.

اگر هرکدام پیدا شود، Identity Store با پیام عملیاتی روشن باز نمی‌شود. هیچ حساب، کیف یا Session به‌صورت خودکار حذف، ادغام یا منتقل نمی‌شود. لازم است داده‌های قدیمی به‌صورت دستی و با تصمیم مالک حساب بررسی شوند.

## فایل‌های اصلی تغییرکرده

- `src/platform/wallet/WalletConnectRuntime.tsx`
- `src/platform/wallet/WalletConnectButton.tsx`
- `src/platform/wallet/appkit.ts`
- `src/components/layout/HeaderCoinBalance.tsx`
- `src/components/access/page-access-gate.css`
- `shared/identity/identity-store.js`
- `tests/identity/identity-routes.test.cjs`
- `scripts/check-layout.mjs`
- `src/platform/wallet/README.md`
- `src/platform/identity/README.md`

فایل‌های قدیمی multi-wallet که دیگر استفاده نمی‌شوند حذف شده‌اند؛ گزارش‌های قدیمی مرتبط با دکمهٔ افزودن کیف نیز با برچسب تاریخی مشخص شده‌اند.

## اعتبارسنجی انجام‌شده

- Layout Check: موفق.
- CSS Duplicate Check: موفق.
- SVG Theme Check: موفق.
- Platform Contracts: موفق.
- Platform Tests: ۷ از ۷ موفق.
- Identity Bootstrap Tests: ۳ از ۳ موفق.
- Syntax فایل‌های TypeScript/TSX تغییرکرده: موفق.
- شبیه‌سازی SQL با SQLite: ردکردن کیف دوم برای یک حساب، ردکردن استفادهٔ مجدد از یک آدرس برای حساب دیگر، ردکردن آدرس خالی، جلوگیری از تغییر مالکیت کیف و ردکردن Session نامنطبق موفق.

## محدودیت اعتبارسنجی

در محیط ساخت فعلی `node_modules` نصب نشده و `better-sqlite3` در دسترس نیست؛ بنابراین `tests/identity/identity-routes.test.cjs`، TypeScript Typecheck کامل و Vite Build کامل در این محیط اجرا نشده‌اند. SQLهای Migration و Trigger با SQLite استاندارد به‌صورت مستقل اجرا و بررسی شده‌اند. تست واقعی اتصال Phantom و WalletConnect نیز به مرورگر و Wallet Provider واقعی نیاز دارد.

## اقدام لازم هنگام Deploy

1. در Reown Dashboard، Multiwallet Linking را برای همان Project ID خاموش نگه دارید.
2. مقدار `VITE_REOWN_PROJECT_ID` در Build محیط Production را با همان Project تطبیق دهید.
3. پیش از Deploy روی دیتابیس Identity موجود، Backup بگیرید.
4. بعد از Deploy، در صورت وجود دادهٔ legacy چندکیفی، خطای preflight را بررسی کنید؛ داده‌ها خودکار حذف یا ادغام نمی‌شوند.
5. پس از نصب وابستگی‌ها، `npm run check:layout`، `npm run test:identity`، `npm run typecheck` و `npm run build:all` را اجرا و سپس اتصال واقعی Phantom و WalletConnect را آزمایش کنید.
