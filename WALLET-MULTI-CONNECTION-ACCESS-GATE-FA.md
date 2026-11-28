# افزودن پشتیبانی چند کیف پول به Access Gate

## خلاصه

مبنای این تغییر `P-MZ-notifications-route-page(1).zip` است. دکمه‌ی اتصال کیف پول در Access Gate اکنون می‌تواند همه‌ی اتصال‌های فعال Solana را که Reown گزارش می‌کند نمایش دهد و امکان اتصال یک کیف جدید را از همان رابط رسمی Reown فراهم کند.

## رفتار رابط

- وقتی یک یا چند اتصال فعال Solana در Reown وجود دارد، برای هر حساب فعال یک دکمه‌ی انتخابی نمایش داده می‌شود.
- دکمه‌ی کیف فعال با برچسب `Current` مشخص می‌شود.
- انتخاب کیف دیگر، با `switchConnection` رسمی Reown آن را فعال می‌کند و سپس همان جریان فعلی SIWS/Sign Message و ورود Maze اجرا می‌شود.
- دکمه‌ی `Connect another wallet` زیر فهرست قرار می‌گیرد و دقیقاً همان نمای Connect رسمی Reown را برای namespace سولانا باز می‌کند.
- اگر Multiwallet Linking فعال باشد، اتصال جدید به فهرست اتصال‌های هم‌زمان اضافه و سپس فعال می‌شود.
- اگر Multiwallet Linking فعال نباشد، Reown در حالت تک‌اتصالی کیف جدید را جایگزین کیف فعال می‌کند؛ Maze این تغییر را نسبت به کیف قبلی تشخیص می‌دهد و همان جریان ورود را برای کیف جدید اجرا می‌کند.
- در صورت لغو Modal یا شکست بارگذاری Runtime، حالت Loading پاک می‌شود.

## قرارداد فنی

### Reown به‌عنوان منبع حقیقت

`WalletConnectRuntime.tsx` از این APIهای رسمی استفاده می‌کند:

- `useAppKitConnections('solana')` برای اتصال‌های فعال و تاریخچه‌ی اتصال‌های اخیر؛
- `useAppKitConnection({ namespace: 'solana' })` برای تشخیص اتصال فعال و سوئیچ بین اتصال‌های فعال؛
- `useAppKitProvider('solana')` برای Sign In With Solana یا امضای پیام با Provider فعال؛
- `useAppKitState()` برای خواندن وضعیت فعال‌بودن Multiwallet.

فقط `connections` فعال به شکل دکمه‌های قابل انتخاب نمایش داده می‌شوند. `recentConnections` شامل کیف‌های Disconnect‌شده است و `switchConnection` برای اتصال فعال تعریف شده؛ بنابراین کیف Disconnect‌شده به‌اشتباه به‌عنوان کیف آماده‌ی امضا معرفی نمی‌شود.

### هویت دقیق Signer

Signer فقط با آدرس سنجیده نمی‌شود. اتصال‌دهنده‌ی فعال (`connectorId`) نیز بخشی از هویت Signer است. این بررسی جلوی استفاده‌ی Provider قبلی را در حالتی می‌گیرد که دو Connector آدرس عمومی یکسانی داشته باشند.

خود Runtime نیز Provider را برای همان آدرس و Connector ثبت‌شده Capture می‌کند و پیش از امضا دوباره بررسی می‌کند که Provider، آدرس و Connector هنوز فعال باشند.

### جریان اتصال کیف جدید

فهرست اتصال‌های فعال پیش از بازشدن Modal به‌عنوان baseline ثبت می‌شود. بعد از بازگشت از Modal، فقط اتصال جدید شناسایی می‌شود؛ سپس با `switchConnection` فعال می‌شود و Login از همان مسیر قبلی انجام می‌گیرد. هیچ مسیر SIWS یا Backend موازی اضافه نشده است.

## پیش‌نیاز Reown

در `appkit.ts` مقدار `features.multiWallet: true` تنظیم شده است. بااین‌حال Reown اعلام می‌کند Multiwallet Linking قابلیت Pro/Enterprise است و باید برای پروژه در Reown Cloud نیز فعال شود. در صورت غیرفعال‌بودن این قابلیت، امکان نگه‌داشتن چند کیف به‌صورت هم‌زمان از سمت SDK وجود ندارد؛ در این حالت دکمه‌ی Connect another همچنان Modal معمولی اتصال را باز می‌کند، اما اتصال جدید جای اتصال قبلی را می‌گیرد. برای نگه‌داری چند اتصال هم‌زمان باید قابلیت Reown فعال شود یا یک مدیر اتصال مستقل Wallet Standard ساخته شود.

مستند رسمی:
- https://docs.reown.com/appkit/features/multiwallet-linking
- https://docs.reown.com/appkit/react/core/hooks

## فایل‌های اصلی تغییرکرده

- `src/platform/wallet/WalletConnectRuntime.tsx`
- `src/platform/wallet/WalletConnectButton.tsx`
- `src/platform/wallet/wallet-connections.ts` (جدید)
- `src/platform/wallet/wallet-connections.test.ts` (جدید)
- `src/components/layout/HeaderCoinBalance.tsx`
- `src/components/access/page-access-gate.css`
- `src/platform/wallet/appkit.ts`
- `scripts/check-layout.mjs`

## اعتبارسنجی انجام‌شده

- `node scripts/check-layout.mjs`: موفق
- `node scripts/check-css-duplicates.mjs`: موفق؛ ۲۲ فایل CSS فعال
- `node scripts/check-svg-theme.mjs`: موفق
- Parse نحوی ۶ فایل TS/TSX تغییرکرده: موفق
- ۵ Assertion اجرایی برای Helperهای فهرست کیف، تشخیص اتصال جدید، تطبیق Signer و قالب آدرس: موفق

## محدودیت اعتبارسنجی

- Vitest کامل اجرا نشد؛ `node_modules` در بسته موجود نیست.
- Typecheck کامل متوقف شد چون `@types/node` و `vite/client` نصب نیستند.
- تست Identity بخشی از Bootstrap را پاس کرد، اما تست Routes به‌دلیل نبود `better-sqlite3` اجرا نشد.
- Build کامل و تست واقعی مرورگر در این محیط انجام نشد.

نسخه‌ی Node فعال محیط `22.16.0` است؛ پروژه در `.nvmrc` نسخه‌ی `22.23.4` را مشخص کرده است.
