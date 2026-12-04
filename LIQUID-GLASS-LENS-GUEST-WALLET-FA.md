> **یادداشت تاریخی:** این سند وضعیت نسخه‌ای قدیمی را توصیف می‌کند. سیاست فعلی MAZE «یک کیف = یک حساب» است؛ قابلیت چندکیف‌پولی و دکمهٔ Connect another wallet حذف شده‌اند. برای وضعیت جاری به `src/platform/wallet/README.md` مراجعه کنید.

# تبدیل دکمه‌های کیف پول مهمان به Liquid Glass Lens

## مبنای کار

این نسخه بر پایهٔ `q-maze-1.2-wallet-glass-fixed.zip` تهیه شده است.

## نتیجهٔ طراحی

دکمه‌های کیف پول در صفحهٔ مهمان، افکت Liquid Glass Lens دریافت کردند؛ با حفظ فرم زاویه‌دار MAZE و بدون گوشهٔ گرد (`border-radius: 0`). نمونهٔ کپسولی Get started فقط از نظر زبان نورپردازی و عمق شیشه‌ای مرجع بوده و هندسهٔ آن به MAZE تحمیل نشده است.

### اجزای افکت

- سطح پایه: پس‌زمینهٔ نیمه‌شفاف مختص Light، Dark و Grass.
- bevel داخلی: بازتاب و لبهٔ باریک با `::before`.
- بازتاب لنزی: نوار نور نرم و محو با `::after`.
- عمق: چند لایهٔ `inset box-shadow` به‌همراه سایهٔ بیرونی.
- شفافیت: `backdrop-filter` و پیشوند `-webkit-backdrop-filter`.
- حالت‌ها: Normal، Hover، Active، Focus-visible و Disabled.
- احترام به تنظیمات دسترس‌پذیری: انتقال‌ها در `prefers-reduced-motion` غیرفعال می‌شوند.

از `filter: contrast(3)` نمونه روی wrapper استفاده نشده است؛ چون تمام متن، نشانگر کیف پول و محتوای فرزند را نیز تقویت و از ظاهر طبیعی خارج می‌کند. افکت لنز فقط به دو pseudo-element خود دکمه محدود شده است.

## فایل‌های تغییرکرده

### `src/styles/theme-tokens.css`

توکن‌های مرکزی Glass برای هر سه تم تعریف/تکمیل شدند:

- `--access-wallet-glass-background`
- `--access-wallet-glass-border`
- `--access-wallet-glass-rim`
- `--access-wallet-glass-rim-soft`
- `--access-wallet-glass-inset-shadow`
- `--access-wallet-glass-hover-border`
- `--access-wallet-glass-highlight`
- `--access-wallet-glass-shadow`
- `--access-wallet-glass-blur`

مقادیر پس‌زمینهٔ هر تم حفظ شدند: Light سفید ۳۰٪، Dark مشکی ۳۰٪ و Grass سبز تیره ۳۰٪.

### `src/styles/style.css`

Rule مشترک `.site-access-wallet .nav-wallet-button.is-primary` به‌روزرسانی شد. افکت برای تمام عناصر این خانواده اعمال می‌شود:

- دکمهٔ اولیهٔ Connect Wallet
- دکمه‌های کیف پول متصل / انتخاب کیف پول
- دکمهٔ Connect another wallet

محتوای دکمه بالای pseudo-elementها نگه داشته می‌شود تا متن و نشانگر اتصال زیر لایهٔ انعکاس نروند.

## فایل‌هایی که تغییر نکردند

- `src/platform/wallet/WalletConnectButton.tsx`
- `src/components/access/PageAccessGate.tsx`
- `src/components/access/page-access-gate.css`
- منطق WalletConnect، SIWS، Identity و session

هیچ تغییری در رفتار اتصال، انتخاب کیف پول، چندکیف‌پولی یا احراز هویت داده نشده است.

## اعتبارسنجی

موفق:

- PostCSS parse برای `style.css` و `theme-tokens.css`
- `scripts/check-css-duplicates.mjs`
- بررسی اختصاصی وجود توکن‌های سه تم
- بررسی وجود pseudo-elementهای لنز و حالت‌های Hover/Active
- بررسی حفظ `border-radius: 0` و `backdrop-filter`
- بررسی وجود کلاس مشترک در دکمه‌های انتخاب کیف پول و افزودن کیف پول

محدودیت‌ها:

- `scripts/check-layout.mjs` در بستهٔ پایه نیز با پیام مربوط به Guest/Protected Feature Trees شکست می‌خورد؛ همان خطا پس از این تغییر باقی است و منطق احراز هویت برای رفع آن تغییر داده نشده است.
- `node_modules` در ZIP وجود ندارد؛ بنابراین Vite build و TypeScript typecheck اجرا نشده‌اند.
- تست نهایی بصری در مرورگر واقعی روی کل اپ اجرا نشده است.
