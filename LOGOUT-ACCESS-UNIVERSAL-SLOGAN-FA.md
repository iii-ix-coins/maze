# بازطراحی نهایی حالت مهمان MAZE — شعار واحد پنج‌کلمه‌ای

## هدف

تبدیل حالت Logout از معرفی جداگانهٔ هر صفحه به یک معرفی واحد برای کل اکوسیستم MAZE، با الهام از ترکیب‌بندی صفحهٔ ورود Facebook: پیام برند در سمت چپ و اقدام ورود در سمت راست.

## پیام نهایی

**Play. Mine. Invest. Watch. Connect.**

این پیام دقیقاً پنج واژه دارد و پنج رفتار اصلی پلتفرم را پوشش می‌دهد: بازی، ماینینگ، سرمایه‌گذاری، تماشا و ارتباط اجتماعی. همین پیام در تمام مسیرهای مهمان نمایش داده می‌شود.

## نتیجهٔ بصری

- عنوان اختصاصی هر صفحه، پاراگراف توضیحی و فهرست چهارقابلیتی حذف شدند.
- پیام پنج‌کلمه‌ای در سمت چپ با تایپوگرافی خوانا و شکست خط کنترل‌شده قرار می‌گیرد؛ واژهٔ `Connect.` با رنگ تأکیدی تم برجسته می‌شود.
- سمت راست به سطحی شفاف و خلوت تبدیل شد و فقط اقدام کیف پول در مرکز آن باقی ماند؛ کارت بزرگ رنگی و توضیح تکراری اتصال حذف شدند.
- جداکنندهٔ ظریف بین دو بخش و گوشه‌نشان‌های قاب MAZE حفظ شدند.
- تا عرض ۸۶۰ پیکسل، پیام در بالا و اقدام اتصال در پایین قرار می‌گیرند و اسکرول مهمان با همین breakpoint فعال است؛ در عرض‌های بسیار کم، اندازهٔ تایپوگرافی نیز کاهش می‌یابد.
- رنگ‌ها از توکن‌های Light، Dark و Grass استفاده می‌کنند و رنگ سطح پنل قدیمی که دیگر مصرفی نداشت حذف شد.

## پوشش صفحات

یک `PageAccessGate` مشترک برای ۹ مسیر: Home، Explore، Maze Hub، Profile، Notifications، Create، Rooms، Live و Waiting Room. هیچ عنوان یا معرفی جداگانه‌ای برای این مسیرها نمایش داده نمی‌شود.

## فایل‌های تغییرکرده

- `src/components/access/PageAccessGate.tsx`
- `src/components/access/page-access-gate.css`
- `src/styles/site.css` (only the guest-access stacking/scroll breakpoint)
- `scripts/check-layout.mjs`
- `LOGOUT-ACCESS-MINIMAL-REFRESH-FA.md` (علامت‌گذاری نسخهٔ قبلی به‌عنوان تاریخچه)

## رفتارهایی که حفظ شدند

- شرط دسترسی Router و جلوگیری از mount شدن صفحات محافظت‌شده برای مهمان
- `WalletConnectButton`، اتصال چند کیف پول و روند SIWS
- وضعیت‌های `checking`، `anonymous`، `authenticating` و `error` و امکان retry
- رفتار Logout/Disconnect و نشست سمت سرور
- Header، Dock، Maze Engine، Room state، WebSocket و منطق بازی

## اعتبارسنجی

موفق:

- `node scripts/check-layout.mjs`
- `node scripts/check-css-duplicates.mjs` — ۲۲ فایل CSS فعال
- `node scripts/check-svg-theme.mjs`
- `node --test tests/identity/identity-bootstrap.test.cjs` — ۳ تست
- تبدیل نحوی TSX با TypeScript `transpileModule`
- Parse فایل CSS با PostCSS

محدودیت محیط:

- `node_modules` در ZIP وجود ندارد؛ بنابراین Vite production build، TypeScript project typecheck و تست کامل مرورگر اجرا نشدند. بررسی مرورگر به‌عنوان تأیید نهایی ظاهری ادعا نمی‌شود.
