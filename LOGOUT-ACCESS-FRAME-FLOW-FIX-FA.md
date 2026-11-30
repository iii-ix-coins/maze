> **یادداشت:** این اصلاح مربوط به چیدمان چهارخانهٔ قبلی است و با بازطراحی Minimal Guest Mode در 2026-11-30 دیگر مبنای هندسهٔ فعلی نیست. گوشه‌های قرمز اکنون مستقیماً به لبه‌های سطح مهمان متصل‌اند.

# اصلاح هماهنگی گوشه قرمز با پنل‌های Logout

## علت
گوشه قرمز پایین در `.site-access-gate::after` با `position: absolute` و `bottom: 0` به انتهای ارتفاع ثابت سطح Access متصل بود. در مقابل، مربع معرفی سمت چپ با `transform: translateY(...)` فقط از نظر بصری جابه‌جا می‌شد و در محاسبه ارتفاع پنل شرکت نمی‌کرد. در نتیجه گوشه قرمز می‌توانست بالاتر از انتهای مربع‌ها دیده شود.

## راه‌حل
- ارتفاع `.site-access-gate` از ارتفاع ثابت به `height: auto` با `min-height: 100%` تغییر کرد تا حداقل سطح صفحه حفظ شود و جریان محتوا نیز اندازه واقعی خود را داشته باشد.
- جابه‌جایی مربع چپ از `transform` به `margin-block-start` در جریان عادی Grid انتقال یافت. مقدار حاشیه با عرض ستون و محدودیت ارتفاع viewport هماهنگ شده است.
- `::after` از موقعیت مطلق خارج و به آیتم Grid در جریان عادی تبدیل شد؛ در نتیجه پس از پنل قرار می‌گیرد و خط افقی آن با انتهای بصری شبکه چهارخانه، شامل ۶ پیکسل سایه، هم‌تراز می‌شود.
- گوشه قرمز بالایی، ابعاد دو پنل، برش چهار کارت، رنگ‌ها، منطق Wallet، مسیرهای احراز هویت و قاب مشترک Login/Logout تغییر نکردند.
- در موبایل، پنل‌ها همچنان زیر هم قرار می‌گیرند و offset مربع معرفی صفر می‌شود؛ marker پس از آخرین پنل قرار می‌گیرد.

## فایل‌های تغییرکرده
- `src/components/access/page-access-gate.css`
- `scripts/check-layout.mjs`
- `LOGOUT-ACCESS-FRAME-FLOW-FIX-FA.md`

## اعتبارسنجی
آزمون Layout اکنون علاوه بر ساختار Access، وجود offset مبتنی بر جریان عادی، موقعیت درون‌جریانی گوشه قرمز پایین، و نبود `translateY` روی پنل معرفی را کنترل می‌کند.

## نتیجه اعتبارسنجی در این نسخه
- `node scripts/check-layout.mjs` — موفق
- `node scripts/check-css-duplicates.mjs` — موفق
- `node scripts/check-svg-theme.mjs` — موفق
- `node --test tests/solana/token-balance-service.test.cjs` — ۴ تست موفق
- `node --test tests/identity/identity-bootstrap.test.cjs` — ۳ تست موفق
- Parse با PostCSS سراسری برای `page-access-gate.css`، `site.css` و `style.css` — موفق

## محدودیت محیط
ZIP شامل `node_modules` نیست. تست کامل Identity Routes به‌دلیل نبود `better-sqlite3` و `check-css-compat` به‌دلیل نبود وابستگی محلی `postcss` اجرا نشدند. Typecheck و Production Build نیز در این محیط تأیید نشده‌اند.
