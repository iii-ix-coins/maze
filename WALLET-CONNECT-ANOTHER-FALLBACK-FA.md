# اصلاح Connect another wallet و چیدمان دکمه‌ها

## مبنا
`P-MZ-notifications-route-page(1).zip`

## علت خطا
پیام Pro/Enterprise توسط خود `WalletConnectButton` تولید می‌شد. Handler قبل از بازکردن Modal، مقدار `multiWalletEnabled` را شرط اجباری می‌کرد و جریان رسمی Connect را متوقف می‌کرد. با این حال، کد از قبل مسیر fallback برای جایگزینی کیف فعال در پروژه‌های فاقد Multiwallet Linking داشت؛ شرط اولیه مانع رسیدن به آن مسیر بود.

## اصلاح رفتار
- شرط اجباری `multiWalletEnabled` از Handler حذف شد.
- Connect another اکنون همان AppKit `open({ view: 'Connect', namespace: 'solana' })` را باز می‌کند.
- در پروژه‌هایی که Multiwallet Linking فعال است، اتصال جدید از فهرست Reown تشخیص داده و فعال می‌شود.
- در پروژه‌های تک‌اتصالی، تغییر کیف فعال نسبت به baseline ذخیره‌شده تشخیص داده می‌شود؛ سپس همان Sign-In Maze برای کیف تازه اجرا می‌شود. در این حالت کیف قبلی هم‌زمان متصل نمی‌ماند؛ این محدودیت پلن/قابلیت Reown است.
- تشخیص تعویض با Address و `connectorId` انجام می‌شود تا دو Provider با یک آدرس یکسان اشتباه نشوند.
- منطق cancel و timeout موجود حفظ شده تا بستن Modal عملیات را معلق نگذارد.

## اصلاح چیدمان
قانون پایه‌ی `.nav-wallet-wrap { display:flex }` خارج از `@layer pages` بود و بر Grid تعریف‌شده داخل `@layer pages` اولویت داشت. قانون unlayered و scoped زیر اضافه شد تا فقط Wallet Gate به ستون تبدیل شود:

`.site-access-wallet .nav-wallet-wrap--access { flex-direction: column; }`

هیچ تغییری در چیدمان دکمه‌ی Wallet در Header یا سایر منوها ایجاد نمی‌شود.

## فایل‌های تغییرکرده
- `src/platform/wallet/WalletConnectRuntime.tsx`
- `src/platform/wallet/WalletConnectButton.tsx`
- `src/platform/wallet/wallet-connections.ts`
- `src/platform/wallet/wallet-connections.test.ts`
- `src/styles/style.css`

## محدودیت
بدون Reown Multiwallet Linking، چند اتصال Solana به‌صورت هم‌زمان در AppKit نگهداری نمی‌شود. در این حالت Connect another همان مسیر رسمی Connect را اجرا می‌کند و کیف جدید جای کیف فعال را می‌گیرد. برای نگهداری چند کیف فعال هم‌زمان باید Multiwallet Linking در Reown فعال باشد یا یک مدیر اتصال مستقل مبتنی بر Wallet Standard طراحی شود.
