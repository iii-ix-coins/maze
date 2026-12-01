> **وضعیت سند:** نسخهٔ ۳۰ نوامبر ۲۰۲۶ با بازطراحی ۱ دسامبر ۲۰۲۶ جایگزین شده است. در نسخهٔ جدید، عنوان صفحه، توضیح و چهار قابلیت حذف شده و شعار مشترک پنج‌کلمه‌ای `Play. Mine. Invest. Watch. Connect.` برای تمام مسیرهای مهمان نمایش داده می‌شود. جزئیات وضعیت فعلی در `LOGOUT-ACCESS-UNIVERSAL-SLOGAN-FA.md` ثبت شده است.

# بازطراحی Minimal Guest Mode — 2026-11-30

## هدف

یکپارچه‌سازی ظاهر تمام صفحات در حالت خروج از حساب با حفظ هویت بصری MAZE و کاهش محسوس تعداد اجزای بصری، متن و سطوح رنگی.

## نتیجهٔ طراحی

- شبکهٔ چهارخانه و پنل‌های بزرگ قبلی حذف شدند.
- سمت معرفی اکنون فقط شامل برچسب Guest Mode، نام صفحه، یک توضیح کوتاه و چهار عنوان قابلیت است.
- سمت اقدام به یک پنل جمع‌وجور با وضعیت Member Access، پیام اتصال و دکمهٔ اصلی کیف پول تبدیل شد.
- رنگ روشن تأکیدی فقط برای عناصر مهم و دکمه مصرف می‌شود؛ سطح پنل از توکن مجزای هر تم استفاده می‌کند.
- نشانه‌های قرمز گوشه‌ای قاب حفظ شدند، اما دیگر به ارتفاع یا سایهٔ کارت‌ها وابسته نیستند.
- در عرض 760px و کمتر، معرفی و اتصال به‌صورت عمودی چیده می‌شوند. در عرض‌های بسیار کم، فهرست قابلیت‌ها نیز تک‌ستونه می‌شود.
- چیدمان در نمایشگرهای کوتاه دسکتاپ فشرده‌تر می‌شود و انیمیشن وضعیت با `prefers-reduced-motion` خاموش می‌شود.

## پوشش مسیرها

کامپوننت مشترک `PageAccessGate` برای تمام ۹ سطح مهمان استفاده می‌شود:

1. Home
2. Explore
3. Maze Hub
4. Profile
5. Notifications
6. Create a game
7. Rooms
8. Live races
9. Waiting room

## محدودهٔ تغییر

- `src/components/access/PageAccessGate.tsx`
- `src/components/access/page-access-gate.css`
- `src/styles/theme-tokens.css`
- `src/styles/site.css` — اصلاح توضیحات معماری، بدون تغییر رفتار قاب
- `src/styles/style.css` — اصلاح توضیح مربوط به دکمهٔ کیف پول
- `scripts/check-layout.mjs`

یادداشت‌های تغییرات قبلی Logout نیز به‌عنوان تاریخچه نگه داشته شده‌اند و با سند فعلی برچسب‌گذاری شده‌اند.

## رفتارهایی که حفظ شدند

- دروازهٔ احراز هویت مشترک Router و جلوگیری از Mount شدن صفحات محافظت‌شده برای مهمان.
- مسیرهای ورود و بازگشت به صفحهٔ اولیه.
- `WalletConnectButton`، اتصال چند کیف پول، امضای ورود و روند SIWS.
- وضعیت‌های checking، authenticating، error و retry.
- teardown نشست و منطق Logout/Disconnect.
- چرخهٔ اجرا و وضعیت Maze Engine، WebSocket و منطق بازی.

## اعتبارسنجی

موفق:

- `node scripts/check-layout.mjs`
- `node scripts/check-css-duplicates.mjs`
- `node scripts/check-svg-theme.mjs`
- `node --test tests/identity/identity-bootstrap.test.cjs` — سه تست
- تبدیل نحوی TSX با TypeScript `transpileModule`
- Parse فایل‌های CSS تغییریافته با PostCSS

محدودیت محیط:

- پوشهٔ `node_modules` در ZIP موجود نیست؛ بنابراین Vite production build و TypeScript typecheck کامل اجرا نشدند.
- Chromium headless در محیط فعلی کامل اجرا نشد؛ در نتیجه screenshot مرورگری به‌عنوان تأیید بصری نهایی ثبت نشده است.
