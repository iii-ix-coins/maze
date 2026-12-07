# اصلاح فاصلهٔ سراسری Scrollbar در تمام صفحات

## مبنا
`pr-sc-maze.zip` ارسالی کاربر.

## علت اختلاف Home و Profile

در Home، نوار سفارشی از قانون عمومی زیر استفاده می‌کرد:

`right: var(--site-scrollbar-inset)`

مقدار ریشه در `src/styles/site.css` برابر بود با:

`--site-scrollbar-inset: clamp(2px, 0.55vw, 3px)`

اما Profile دو Override داشت که فاصله را حذف می‌کردند:

- در `.route-page--authenticated-profile` مقدار `--site-scrollbar-inset: 0px` تعریف شده بود.
- در `.route-page--authenticated-profile > .route-scrollbar` مقدار `right: 0` اعمال می‌شد.

در نتیجه Track و Thumb روی لبهٔ داخلی Border قاب Profile قرار می‌گرفتند، درحالی‌که Home از فاصلهٔ سراسری استفاده می‌کرد.

## اصلاح انجام‌شده

فایل `src/styles/site.css`:

1. Override مقدار صفر برای `--site-scrollbar-inset` از Profile حذف شد.
2. Rule اختصاصی Profile برای `right: 0` و عرض Scrollbar حذف شد.
3. Ruleهای اختصاصی Track/Thumb در Profile که `right` و `width` را دوباره تعیین می‌کردند حذف شدند؛ این ویژگی‌ها اکنون فقط از Rule مشترک `.route-scrollbar-track, .route-scrollbar-thumb` دریافت می‌شوند.
4. توکن سراسری موجود حفظ شد: `clamp(2px, 0.55vw, 3px)`. این مقدار اکنون تنها مرجع فاصلهٔ بصری نوار از قاب در تمام صفحات است.
5. عرض ناحیهٔ نامرئی تعامل در Profile برابر `calc(var(--profile-frame-padding) - var(--site-scrollbar-inset))` شد؛ بنابراین با انتقال نوار به فاصلهٔ سراسری، لبهٔ چپ ناحیهٔ Drag همچنان با انتهای محتوای Profile هم‌تراز می‌ماند و روی محتوا نمی‌افتد.

## آزمون Regression

` scripts/check-layout.mjs ` به‌روزرسانی شد تا موارد زیر را کنترل کند:

- Profile دیگر Override موقعیت Scrollbar ندارد.
- Track و Thumb از Rule مشترک استفاده می‌کنند.
- Rule عمومی Scrollbar به `--site-scrollbar-inset` وابسته است.
- مقدار ریشهٔ فاصله دقیقاً همان `clamp(2px, 0.55vw, 3px)` است.
- پدینگ داخلی فشرده و متقارن Profile حفظ شده است.

## محدودهٔ تغییرات

- `src/styles/site.css`
- `scripts/check-layout.mjs`
- این گزارش

هیچ تغییر دیگری در Router، Profile، Logout، منطق Scrollbar، بازی، Wallet یا رنگ تم‌ها انجام نشده است.
