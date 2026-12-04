> **یادداشت تاریخی:** این سند وضعیت نسخه‌ای قدیمی را توصیف می‌کند. سیاست فعلی MAZE «یک کیف = یک حساب» است؛ قابلیت چندکیف‌پولی و دکمهٔ Connect another wallet حذف شده‌اند. برای وضعیت جاری به `src/platform/wallet/README.md` مراجعه کنید.

> **وضعیت سند:** طراحی چهارخانهٔ این نسخه در بازطراحی Minimal Guest Mode مورخ 2026-11-30 جایگزین شده است. این سند فقط تاریخچهٔ پیاده‌سازی قبلی را ثبت می‌کند؛ وضعیت فعلی در `LOGOUT-ACCESS-MINIMAL-REFRESH-FA.md` آمده است.

# گزارش تغییرات داشبورد Logout

## مبنای تغییر

این تغییرات بر اساس ساختار همین نسخه از `nw-maze.zip` و تصویر مرجع `LogOut Mode.png` اعمال شده‌اند. طراحی Logout در کامپوننت مشترک `PageAccessGate` پیاده‌سازی شده است؛ بنابراین ظاهر جدید بین صفحات جداگانه کپی نشده است.

## نتیجه طراحی

- سمت چپ: یک قاب مربعی شامل چهار کارت هم‌اندازه با فاصله مرکزی و برش‌های مورب در گوشه‌های بیرونی و داخلی.
- سمت راست: یک قاب مربعی مستقل برای اتصال کیف پول با برش گوشه بالا-چپ و پایین-راست.
- عنوان هر صفحه در کارت اول نمایش داده می‌شود و چهار کارت، معرفی کوتاه و صفحه‌محور را نشان می‌دهند.
- نوشته‌های اضافی قبلی مانند آیکون قفل، `Continue securely`، توضیحات بالای دکمه و یادداشت امنیتی پایین دکمه از Access Gate حذف شده‌اند.
- دکمه‌های کیف پول، فهرست کیف‌های متصل و `Connect another wallet` از همان `WalletConnectButton` و منطق قبلی استفاده می‌کنند.
- عنوان قابل مشاهده کیف متصل به آدرس کوتاه‌شده محدود شده است؛ نام Provider و آدرس کامل همچنان در `title` و `aria-label` قابل دسترس هستند.
- نشان متنی `Current` پنهان شده است؛ وضعیت کیف فعال از طریق `aria-current` روی دکمه حفظ می‌شود.

## صفحات پوشش داده‌شده

شش صفحه اصلی:

1. Home
2. Explore
3. Maze Hub
4. Create a game
5. Notifications
6. Profile

همچنین حالت‌های داخلی Maze شامل Rooms، Live races و Waiting room نیز در همان کامپوننت چهار کارت معرفی اختصاصی دارند.

## رفتار قاب و واکنش‌گرایی

- عرض قاب مشترک سایت در حالت Logout تا ۱۳۲۰ پیکسل افزایش پیدا می‌کند.
- این تغییر با وجود `.feature-page-shell--access` فعال می‌شود؛ صفحات احراز هویت‌شده مقدار اصلی ۹۰۰ پیکسلی خود را حفظ می‌کنند.
- پنل معرفی در دسکتاپ پایین‌تر از پنل Wallet قرار می‌گیرد.
- در نمایشگرهای کوتاه، عرض مربع‌ها متناسب با ارتفاع قابل استفاده محدود می‌شود.
- در عرض ۷۶۰ پیکسل و کمتر، دو پنل زیر هم قرار می‌گیرند و قاب محتوا اسکرول عمودی می‌گیرد.
- رنگ پنل Wallet و سایه قاب چهارخانه برای تم‌های Light، Dark و Grass از توکن‌های مجزا استفاده می‌کنند. در تم Grass رنگ‌ها با تصویر مرجع هماهنگ شده‌اند.

## فایل‌های تغییرکرده

- `src/components/access/PageAccessGate.tsx`
- `src/components/access/page-access-gate.css`
- `src/styles/site.css`
- `src/styles/theme-tokens.css`
- `src/styles/style.css`
- `src/platform/wallet/WalletConnectButton.tsx`
- `scripts/check-layout.mjs`

## کنترل‌های اجراشده

موفق:

- `npm run check:layout`
- `npm run check:css:duplicates`
- `npm run check:svg-theme`
- `npm run test:token-balance`
- `node --test tests/identity/identity-bootstrap.test.cjs`
- بررسی Syntax برای دو فایل TSX تغییریافته با TypeScript transpile
- تجزیه PostCSS برای چهار فایل CSS تغییریافته
- بررسی AST: هر ۹ مقصد Access دقیقاً چهار کارت معرفی دارد.

محدودیت‌های محیط بررسی:

- `npm run typecheck` کامل نشد؛ در ZIP پوشه `node_modules` موجود نیست و تایپ‌های `node` و `vite/client` در دسترس نبودند.
- `npm run test:identity` به دلیل نبود پکیج `better-sqlite3` در محیط، در فایل تست وابسته به پایگاه داده متوقف شد؛ سه تست فایل Identity Bootstrap جداگانه موفق شدند.
- Production Build و تست بصری داخل مرورگر اجرا نشدند؛ وابستگی‌های پروژه نصب نشده‌اند.

هیچ تغییری در Game Engine، Game Loop، WebSocket، Room Store، APIهای سرور یا منطق احراز هویت اعمال نشده است.
