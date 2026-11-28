# گزارش تبدیل Notification به صفحه‌ی مستقل SPA

## هدف

درخواست نهایی این بود که یکسان‌سازی Notification فقط ظاهری نباشد: کلیک روی آیکون Dock باید مانند سایر مقصدهای اصلی سایت یک صفحه‌ی کامل باز کند، نه یک Popover شناور.

## تغییرات معماری

1. در `shared/site-routes.json` مسیر `/notifications` به‌عنوان Route مستقل با `soft: true` و `server: spa` ثبت شد.
2. آیکون Dock از `button` به یک `DockLink` عادی تبدیل شد؛ URL واقعی، active state و `aria-current="page"` را از همان قرارداد مشترک Navigation می‌گیرد.
3. `src/app/router.tsx` صفحه‌ی Notifications را lazy-load می‌کند و آن را به `PAGE_COMPONENTS` اضافه می‌کند.
4. `src/app/route-loaders.ts` هم بارگذاری تنبل و هم preload مسیر Notifications را پشتیبانی می‌کند؛ بنابراین اولین ورود نیز از مسیر یکسان SPA عبور می‌کند.
5. `NotificationsPage` در `src/features/notifications/NotificationsPage.tsx` ساخته شد و از `PageMenuFrame` مشترک استفاده می‌کند.
6. هنگام Logout، `/notifications` مانند سایر Routeهای محافظت‌شده از `PageAccessGate` مشترک عبور می‌کند.
7. `NotificationCenter` قدیمی، پنل شناور، listenerهای بستن با کلیک بیرون/Escape و CSSهای اختصاصی Popover حذف شدند.
8. CSS صفحه‌ی جدید به فهرست Stylesheetهای فعال `check-css-duplicates.mjs` اضافه شد.

## وضعیت داده‌ها

در سورس مبنا API یا Store اعلان‌ها موجود نیست. به همین دلیل صفحه با Empty State صادقانه نمایش داده می‌شود و هیچ Notification ساختگی، endpoint یا منطق Backend جدیدی اضافه نشده است. اتصال اعلان‌های واقعی/Push می‌تواند بعداً با همان صفحه و بدون تغییر Navigation پیاده‌سازی شود.

## اعتبارسنجی انجام‌شده

- `node scripts/check-layout.mjs` — موفق.
- `node scripts/check-css-duplicates.mjs` — موفق؛ ۲۲ فایل CSS فعال.
- `node scripts/check-svg-theme.mjs` — موفق.
- Parse نحوی TypeScript/TSX برای ۶ فایل تغییرکرده — موفق.
- Parse فایل CSS جدید با PostCSS — موفق.
- بررسی وجود asset آیکون Notification — موفق.
- بررسی Manifest مسیر `/notifications` و SPA/server flags — موفق.

## محدودیت

`node_modules` در ZIP وجود ندارد؛ بنابراین Vitest، Typecheck کامل، Production Build و تست بصری مرورگر در این محیط اجرا نشدند. تست‌های معماری/ایستا و Parseهای ذکرشده اجرا شده‌اند، اما Build نهایی و رفتار بصری باید در محیط پروژه با وابستگی‌های نصب‌شده نیز بررسی شوند.

## فایل‌های اصلی

- `shared/site-routes.json`
- `src/components/navigation/SiteNavigation.tsx`
- `src/app/router.tsx`
- `src/app/route-loaders.ts`
- `src/components/access/PageAccessGate.tsx`
- `src/features/notifications/NotificationsPage.tsx`
- `src/features/notifications/notifications-page.css`
- `src/styles/site.css`
- `scripts/check-layout.mjs`
- `scripts/check-svg-theme.mjs`
- `scripts/check-css-duplicates.mjs`
- `src/app/routes.test.ts`
