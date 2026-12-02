# اصلاح شیشه‌ای دکمه‌های کیف پول در حالت Logout

## مبنای تغییر

این اصلاح بر اساس `q-maze-1.2.zip` انجام شده است. محدوده فقط ظاهر دکمه‌های کیف پول در `.site-access-wallet` است؛ منطق اتصال، انتخاب کیف پول، چندکیف‌پولی، احراز هویت و نشست‌ها تغییر نکرده‌اند.

## علت‌های مشکل

1. پس‌زمینه‌های نیمه‌شفاف هر تم با سطح میزبان تقریباً هم‌رنگ بودند. در نتیجه ترکیب رنگ ۳۰٪ روی یک سطح یکدست، تفاوت بصری مشخصی تولید نمی‌کرد؛ `backdrop-filter` نیز روی پس‌زمینهٔ یکنواخت عملاً قابل مشاهده نیست.
2. دکمهٔ پایهٔ `.nav-wallet-button.is-primary` دارای `border: 0` بود. دکمهٔ «Connect another wallet» کلاس `is-connected` نداشت؛ بنابراین Border سبز دکمهٔ کیف پول متصل را نیز نمی‌گرفت و تقریباً فقط متن آن دیده می‌شد.
3. اندازهٔ فونت `.nav-wallet-button .nav-wallet-address` به‌صورت مستقل روی `0.9rem` تنظیم شده بود. بزرگ‌کردن `font-size` خود دکمه به این فرزند با اندازهٔ صریح منتقل نمی‌شد.
4. آزمون Layout در همین ZIP هنوز نسبت ستون‌ها و نقطهٔ شکست قدیمی را انتظار داشت، در حالی که CSS واقعی از ستون‌های ۵۰/۵۰ و نقطهٔ شکست ۷۲۰ پیکسل استفاده می‌کرد.

## تغییرات

### `src/styles/theme-tokens.css`

توکن‌های ریشه‌ای شیشه اضافه/تکمیل شدند:

- `--access-wallet-glass-background`: مقدار تم‌محور؛ رنگ‌های Light، Dark و Grass بدون تغییر باقی ماندند.
- `--access-wallet-glass-border`: Border خنثی/هماهنگ با خط تم از طریق `--ar-line-rgb`.
- `--access-wallet-glass-highlight`: انعکاس سفید خنثی برای سطح شیشه‌ای.
- `--access-wallet-glass-shadow`: سایهٔ بیرونی مورد درخواست.
- `--access-wallet-glass-blur`: مقدار `2.5px` مورد درخواست.

### `src/styles/style.css`

Rule مشترک `.site-access-wallet .nav-wallet-button.is-primary` برای هر سه نوع دکمه اعمال می‌شود:

- اتصال اولیه (`Connect Wallet`)
- گزینه‌های کیف پول‌های متصل (`.site-access-wallet-choice`)
- افزودن کیف پول (`.site-access-wallet-add` / `Connect another wallet`)

برای قابل‌تشخیص شدن سطح شیشه‌ای روی پس‌زمینهٔ یکدست، علاوه بر رنگ نیمه‌شفاف تم، گرادیانت بازتابی خنثی، Border، سایهٔ داخلی ملایم و Blur اضافه شد. Hover و Active همان پایهٔ شیشه‌ای را حفظ می‌کنند و فقط نور، Border، سایه و موقعیت را تغییر می‌دهند.

فونت مستقیم دکمه از `clamp(18px, 5.2vw, 22px)` استفاده می‌کند. اندازهٔ آدرس کیف پول نیز با Rule اختصاصی مهمان به `clamp(16px, 2vw, 18px)` افزایش یافته تا Rule عمومی `0.9rem` آن را کوچک نکند.

### `scripts/check-layout.mjs`

انتظارهای قدیمی آزمون Layout برای نسبت ۱٫۰۸/۰٫۹۲ و نقطهٔ شکست ۸۶۰ پیکسل با ساختار واقعی ۵۰/۵۰ و ۷۲۰ پیکسل همگام شدند. همچنین آزمون وجود توکن‌ها، گرادیانت، Border و حالت‌های Hover/Active/فونت آدرس اضافه شد.

## فایل‌هایی که عمداً تغییر نکردند

- `src/platform/wallet/WalletConnectButton.tsx`
- `src/components/access/PageAccessGate.tsx`
- `src/components/access/page-access-gate.css`
- کدهای WalletConnect، AppKit، SIWS، Identity و server/session

تمام دکمه‌ها از کلاس‌های مشترک موجود استفاده می‌کنند؛ تغییر JSX یا منطق اتصال لازم نبود.

## اعتبارسنجی

موفق:

- `node scripts/check-layout.mjs`
- `node scripts/check-css-duplicates.mjs`
- Parse فایل‌های CSS مرتبط با PostCSS
- بررسی وجود مقادیر Glass در هر سه تم
- بررسی وجود Ruleهای مشترک Normal، Hover، Active و فونت آدرس

محدودیت‌ها:

- `node_modules` در ZIP موجود نیست؛ بنابراین Vite build و TypeScript typecheck اجرا نشدند.
- `check-svg-theme.mjs` در ZIP ورودی نیز پیش از این تغییرات به علت قرارداد مستقل رنگ SVG اصلی Grass شکست می‌خورد؛ این مورد مرتبط با دکمهٔ کیف پول نیست و عمداً در این اصلاح تغییر نکرد.
- تست بصری واقعی مرورگر اجرا نشد.

## نکتهٔ بصری

`backdrop-filter` جزئیات پشت دکمه را محو می‌کند؛ اگر پشت دکمه سطح کاملاً یکنواخت باشد، خود Blur به‌تنهایی قابل مشاهده نیست. Border، انعکاس گرادیان و سایهٔ داخلی کمک می‌کنند سطح شیشه‌ای حتی روی زمینهٔ یکنواخت نیز قابل تشخیص باشد.
