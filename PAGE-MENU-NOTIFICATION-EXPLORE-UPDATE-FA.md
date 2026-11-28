# گزارش یکپارچه‌سازی منوی صفحات، اعلان‌ها و جست‌وجوی Explore

## مبنای تغییرات

این نسخه مستقیماً از `P-MZ.zip` تهیه شده است. تغییرات در لایه‌ی مشترک رابط انجام شده‌اند و منطق Engine، الگوریتم‌های بازی، Game Loop، WebSocket و Backend اتاق‌ها تغییر نکرده‌اند.

## ۱. قاب منویی مشترک

کامپوننت `src/components/layout/PageMenuFrame.tsx` و استایل مرکزی `src/components/layout/page-menu-frame.css` مرجع واحد قاب عنوان/توضیح/عملیات صفحات هستند.

این قاب در صفحات Home، Explore، Maze Hub، Profile و نوار Create/Rooms/Live بازی استفاده می‌شود. هر صفحه می‌تواند تعداد و عملکرد متفاوتی از Actionها داشته باشد، اما ساختار قاب و ظاهر پایه‌ی Actionها از یک قرارداد مشترک می‌آید.

در منوی Maze، تب‌های قدیمی قرصی و Glider اختصاصی از ظاهر منو خارج شدند. تب‌ها اکنون از همان ظاهر Actionهای صفحات سایت استفاده می‌کنند؛ منطق انتخاب تب، وضعیت‌ها، شمارنده‌ها و کنترل صفحه‌کلید حفظ شده است.

## ۲. یکپارچه‌سازی واقعی Notification به‌صورت صفحه

در اصلاح نهایی، Notification دیگر Popover متصل به Dock نیست. آیکون اعلان اکنون یک لینک عادی `DockLink` است که به مسیر `/notifications` می‌رود؛ بنابراین از همان Navigation، تاریخچه‌ی مرورگر، active state، View Transition و قاب محتوای مشترک صفحات پیروی می‌کند.

مسیر `/notifications` در `shared/site-routes.json` به‌عنوان Route مستقل SPA ثبت شده است (`soft: true`, `server: spa`, `navKey: notifications`). `AppRouter` صفحه را به‌صورت Lazy Load نمایش می‌دهد و `NotificationsPage` از `PageMenuFrame` مشترک استفاده می‌کند. در حالت Logout نیز همین مسیر از `PageAccessGate` مشترک عبور می‌کند.

کامپوننت و CSS قدیمی Popover، از جمله رویدادهای کلیک بیرون و Escape و پنل شناور Dock، حذف شده‌اند. Dock اکنون فقط شش لینک هم‌ساخت دارد و اعلان‌ها مانند Profile و Explore یک مقصد صفحه‌ای واقعی هستند.

در سورس مبنا هنوز API/Store سمت سرور برای داده‌ی Notification وجود ندارد؛ بنابراین صفحه فعلاً Empty State واقعی و بدون داده‌ی ساختگی نمایش می‌دهد. اتصال اعلان‌های زنده مرحله‌ی جداگانه‌ای است و در این تغییر Backend جدیدی اختراع نشده است.

## ۳. جست‌وجوی Explore

جست‌وجوی Explore به داده‌ی واقعی اتاق‌های موجود متصل است و فیلدهای کد اتاق، میزبان، وضعیت، اندازه‌ی Maze و اطلاعات هدف/رهبر را فیلتر می‌کند. برای دریافت داده، همان API خواندنی `/rooms` و Hook مشترک `useGameFeedSnapshot` که در Home نیز استفاده می‌شود، به کار می‌روند؛ API یا منطق Backend جدیدی اضافه نشده است.

## ۴. اعتبارسنجی انجام‌شده

- `node scripts/check-layout.mjs` — موفق
- `node scripts/check-svg-theme.mjs` — موفق
- `npm run check:css:duplicates` — موفق؛ ۲۱ فایل CSS فعال بدون تکرار ناسازگار بررسی شدند.

## ۵. محدودیت اعتبارسنجی

Typecheck کامل اجرا نشد؛ محیط فاقد type definitionهای `node` و `vite/client` است. اجرای Vitest نیز به‌دلیل نصب‌نشدن کامل وابستگی‌ها با `vitest: not found` متوقف شد. نسخه‌ی Node محیط `22.16.0` و نسخه‌ی موردنیاز پروژه طبق `.nvmrc` برابر `22.23.4` است. بنابراین Production Build و تست واقعی مرورگر در این محیط تأیید نشده‌اند.

## فایل‌های کلیدی

- `src/components/layout/PageMenuFrame.tsx`
- `src/components/layout/page-menu-frame.css`
- `src/features/notifications/NotificationsPage.tsx`
- `src/app/router.tsx`
- `src/app/route-loaders.ts`
- `shared/site-routes.json`
- `src/components/navigation/SiteNavigation.tsx`
- `src/features/home/use-game-feed-snapshot.ts`
- `src/features/explore/ExplorePage.tsx`
- `src/features/maze/ui/react/MazeMenu.tsx`
- `scripts/check-layout.mjs`
- `scripts/check-svg-theme.mjs`
