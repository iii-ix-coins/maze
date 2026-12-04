# بازگردانی حالت Profile-only برای مهمان‌ها در vh-bg-maze

## مبنای تغییر

این اصلاحات روی ساختار `vh-bg-maze.zip` اعمال شده‌اند. تغییرات پس‌زمینهٔ SVG، توکن‌های دو‌رنگ تم و Foundation معماری موجود حفظ شده‌اند.

## رفتار نهایی

- تا زمانی که وضعیت Identity مشخص نشده، هیچ صفحهٔ محافظت‌شده‌ای Mount نمی‌شود.
- پس از مشخص‌شدن وضعیت `anonymous` یا `error`، فقط مسیر `/profile` مجاز است.
- هر مسیر دیگر، شامل `/`، `/explore`، `/maze`، `/maze.html`، `/play`، `/notifications`، مسیرهای Create/Rooms/Live در query و مسیر ناشناخته، با `history.replaceState` به `/profile` برمی‌گردد.
- محتوای Access Gate برای تمام حالت‌های مهمان، محتوای Profile است.
- در Dock فقط Profile دارای لینک فعال است. Home، Explore، Maze، Create و Notifications فاقد `href`، دارای `aria-disabled` و خارج از ترتیب Tab هستند.
- لوگوی بالا در حالت مهمان به Profile و در حالت احراز‌شده به Home می‌رود.
- پس از ورود کیف پول، مقصد بازگشت فقط مسیر مجاز Profile است؛ آدرس قدیمی یا مسیر غیرمجاز به ورود موفق منتقل نمی‌شود.
- `App.tsx` نیز تا قبل از احراز هویت Route مؤثر را Profile در نظر می‌گیرد؛ در نتیجه بارگذاری مهمان روی URL ماز، منتظر آماده‌شدن Maze Engine نمی‌ماند.

## فایل‌های تغییرکرده

1. `src/app/routes.ts`
   - افزودن `GUEST_DEFAULT_ROUTE_ID` و `isGuestAllowedPath`.
2. `src/app/router.tsx`
   - افزودن Redirect مرکزی پس از resolve شدن Identity.
   - استفاده از `replaceTo` تا مسیر غیرمجاز وارد History مهمان نشود.
   - نمایش Access Gate پروفایل برای تمام حالت‌های Logout.
   - عدم Mount کردن صفحه یا Engine محافظت‌شده برای مهمان.
3. `src/app/navigation.ts`
   - بازگرداندن `replaceTo` بدون View Transition و بدون ایجاد History entry جدید.
4. `src/components/navigation/SiteNavigation.tsx`
   - بازگرداندن `guestMode`، فعال‌بودن Profile و غیرفعال‌سازی سایر Dock items و Create.
5. `src/styles/site.css`
   - افزودن حالت بصری کم‌رنگ و غیرقابل‌تعامل برای آیتم‌های Dock غیرفعال؛ بدون افزودن رنگ سوم.
6. `src/components/layout/SiteChromeHosts.tsx`
   - مقصد لوگو وابسته به وضعیت احراز هویت.
7. `src/platform/identity/IdentityProvider.tsx`
   - محدودکردن `returnTo` ورود مهمان به Profile.
8. `src/app/App.tsx`
   - انتخاب Route مؤثر Profile تا زمان احراز هویت؛ هم‌راستا کردن عنوان صفحه و Page Loader.
9. `src/app/routes.test.ts`
   - آزمون سیاست مسیرهای مجاز و غیرمجاز مهمان.
10. `scripts/check-layout.mjs`
    - افزودن کنترل Regression برای مسیر Profile-only، Dock، لوگو، مقصد Login و Redirect بدون انیمیشن.
    - هم‌راستا کردن چند assertion قدیمی با ظاهر فعلی پروژه: دکمهٔ تخت Wallet و رنگ Grass مطابق قرارداد دو‌رنگ. این موارد فقط آزمون‌ها هستند و ظاهر/استایل Wallet تغییر نکرده است.

## اعتبارسنجی انجام‌شده

- `npm run check:layout`: موفق.
- `npm run check:css:duplicates`: موفق؛ ۲۲ فایل CSS فعال.
- `npm run check:svg-theme`: موفق.
- `npm run check:platform-contracts`: موفق.
- `npm run test:platform`: موفق؛ ۷ از ۷.
- اجرای مستقیم تابع واقعی `isGuestAllowedPath`: موفق؛ فقط `/profile` مجاز شناخته شد.
- TypeScript transpile/syntax برای ۸ فایل تغییرکرده: موفق.
- `node --check scripts/check-layout.mjs`: موفق.

## محدودیت آزمون

- `npm run test:identity` کامل نشد، چون بستهٔ ورودی `node_modules` ندارد و وابستگی `better-sqlite3` در محیط حاضر نصب نیست. سه تست ابتدایی اجرا شدند و آزمون فایل `identity-routes.test.cjs` پیش از اجرای Assertionها به‌علت نبود این وابستگی متوقف شد.
- Typecheck کامل و Build نهایی Vite اجرا نشدند؛ `node_modules` در ZIP پایه وجود ندارد.
- تست مرورگر واقعی و تست end-to-end با Wallet انجام نشده است.

## موارد عمداً تغییرنکرده

- SIWS و منطق تأیید امضای کیف پول.
- API و قراردادهای Identity.
- Maze Engine و منطق بازی.
- معماری داده، Migrationها و Event Contracts.
- فایل‌های `horizontal-maze-bg.svg` و `vertical-maze-bg.svg` و پیاده‌سازی پس‌زمینهٔ سراسری.
- پالت رنگ دو‌رنگ Light/Dark و Grass.
