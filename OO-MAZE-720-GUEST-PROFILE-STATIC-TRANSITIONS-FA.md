# گزارش اصلاحات OO-MAZE-720

## هدف

این نسخه بر اساس `oo-maze-720.zip` اصلاح شده است تا:

1. در حالت Logout فقط Profile قابل دسترسی باشد و مقصد پیش‌فرض مهمان نیز `/profile` باشد.
2. تغییر تم فقط رنگ‌ها را عوض کند؛ بدون View Transition، Fade، Slide یا انیمیشن انتقالی.
3. در حالت Login نیز تغییر Route باعث حرکت یا Fade قاب مرکزی محتوا نشود.

## تغییرات پیاده‌سازی

### دسترسی مهمان و Profile-only

- `src/app/routes.ts`
  - `GUEST_DEFAULT_ROUTE_ID` و `isGuestAllowedPath()` اضافه شده‌اند.
  - فقط مسیر Profile به‌عنوان مقصد مجاز مهمان شناخته می‌شود.
- `src/app/router.tsx`
  - تا زمانی که کاربر احراز هویت نشده، تنها `PageAccessGate` با `page="profile"` رندر می‌شود.
  - صفحه‌های Home، Explore، Maze، Notifications و سایر مقصدهای محافظت‌شده برای مهمان Mount نمی‌شوند.
  - پس از مشخص‌شدن وضعیت نشست، هر مسیر غیر از Profile با `replaceState` به `/profile` برگردانده می‌شود تا مسیر ممنوع در تاریخچه Back باقی نماند.
  - داده‌های دسترس‌پذیری و `data-route-page` نیز در حالت مهمان Profile را منعکس می‌کنند.
- `src/components/navigation/SiteNavigation.tsx`
  - در حالت مهمان تمام داک به‌جز Profile غیرفعال است؛ لینک غیرفعال `href` ندارد و از ترتیب فوکوس صفحه‌کلید خارج می‌شود.
  - Profile همیشه مقصد فعال مهمان است.
- `src/components/layout/SiteChromeHosts.tsx`
  - کلیک روی لوگوی سایت در حالت مهمان به Profile می‌رود.
- `src/platform/identity/IdentityProvider.tsx`
  - اگر مهمان از مسیر غیرمجاز وارد فرآیند Login شود، پس از موفقیت به Profile برمی‌گردد؛ مقصد بیرونی یا مسیر محافظت‌شده از این مسیر پذیرفته نمی‌شود.

### حذف حرکت قاب مرکزی هنگام تغییر Route

- `src/app/navigation.ts`
  - Routeهای هم‌سند ابتدا Preload می‌شوند و سپس بدون درخواست View Transition Commit می‌شوند.
  - `replaceTo()` برای Redirect مهمان اضافه شده و از `history.replaceState` استفاده می‌کند.
- `src/styles/site.css` و `src/styles/style.css`
  - سطح مرکزی از View Transition جدا شده است.
  - انیمیشن و Translate مربوط به قاب مرکزی غیرفعال شده‌اند.
  - Snapshotهای Root و Route نیز انیمیشن نمی‌گیرند.
- `src/platform/identity/IdentityProvider.tsx`
  - تغییر وضعیت Login/Logout مستقیماً Commit می‌شود و قاب مرکزی را وارد Transition نمی‌کند.
- `src/features/maze/ui/react/MazeMenu.tsx`
  - تعویض تب‌های Create / Rooms / Live بدون Transition قاب یا تب انجام می‌شود.
- `src/features/maze/MazeFrame.tsx`
  - نمایش Surface پس از آماده‌شدن Engine بدون Fade یا انتقال انجام می‌شود.
- `src/platform/transition-coordinator.ts`
  - مسیرهای ناوبری سند کامل بدون انیمیشن خروج یا ورود اجرا می‌شوند.
  - تابع قدیمی پاک‌سازی Marker ورودی سند برای سازگاری، Marker باقی‌مانده را مصرف می‌کند ولی انیمیشن اجرا نمی‌کند.

### تغییر تم فقط با تعویض رنگ

- `src/features/theme/theme.ts`
  - `applySiteTheme()` مستقیماً `html[data-theme]` را به‌روزرسانی می‌کند.
  - هیچ `startThemeViewTransition` یا Snapshot سندی اجرا نمی‌شود.
  - کلاس موقت `theme-change-static` هنگام ثبت تم، CSS Transitionها را برای دو Frame متوقف می‌کند؛ پس رنگ‌ها بدون Tween عوض می‌شوند.
  - پس از Commit، کلاس برداشته می‌شود تا Hover و انیمیشن‌های داخلی مستقل به کار خود ادامه دهند.
- `src/styles/style.css`
  - `::view-transition` مربوط به Root و Route به‌صورت صریح بدون انیمیشن نگه داشته می‌شود.

### مستندات و تست‌ها

- `src/app/routes.test.ts`: تست سیاست Profile-only برای مهمان و مسیرهای ممنوع.
- `scripts/check-layout.mjs`: قرارداد جدید Profile-only و Route/Theme بدون حرکت را کنترل می‌کند.
- `src/features/maze/README.md` و `src/components/navigation/README.md`: مستندات با رفتار جدید هماهنگ شده‌اند.
- کامنت‌های مرتبط با Page Loading و Engine نیز از توضیح Transition قدیمی پاک‌سازی شده‌اند.

## رفتارهایی که عمداً حفظ شده‌اند

- انیمیشن‌های داخلی Wizard و مرحله‌های Create.
- انیمیشن‌های Rooms، Lobby، Toast و بازخوردهای بازی.
- حلقهٔ اصلی Gameplay و انیمیشن Canvas.
- رفتارهای Wallet، SIWS، Login و Logout و پروتکل‌های سمت سرور.
- تغییر تم و ذخیره‌سازی دو کلید تاریخی تم.
- مسیرهای کامل کاربران واردشده.

این تغییر صرفاً ناوبری و انتقال سطح مرکزی را ثابت می‌کند؛ انیمیشن‌های محلی و بازخورد تعاملی به‌صورت کلی حذف نشده‌اند.

## اعتبارسنجی انجام‌شده

موفق:

- `node scripts/check-layout.mjs`
- `node scripts/check-css-duplicates.mjs`
- `node scripts/check-svg-theme.mjs`
- بررسی Syntax با TypeScript `transpileModule` برای ۱۲ فایل TS/TSX مرتبط.

محدودیت محیط:

- `tsc --project tsconfig.json --noEmit` اجرا شد اما به‌دلیل نبود `node_modules` و در نتیجه نبود `@types/node` و `vite/client` متوقف شد.
- Build کامل Vite، اجرای Vitest و تست بصری واقعی مرورگر در این محیط انجام نشدند.

## فایل‌های اصلی تغییرکرده

- `src/app/routes.ts`
- `src/app/router.tsx`
- `src/app/navigation.ts`
- `src/app/routes.test.ts`
- `src/components/navigation/SiteNavigation.tsx`
- `src/components/navigation/README.md`
- `src/components/layout/SiteChromeHosts.tsx`
- `src/components/layout/PageLoadingProvider.tsx`
- `src/features/theme/theme.ts`
- `src/features/maze/ui/react/MazeMenu.tsx`
- `src/features/maze/MazeFrame.tsx`
- `src/features/maze/engine/boot.ts`
- `src/features/maze/README.md`
- `src/platform/identity/IdentityProvider.tsx`
- `src/styles/style.css`
- `src/styles/site.css`
- `scripts/check-layout.mjs`
