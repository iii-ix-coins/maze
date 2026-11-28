# گزارش یکپارچه‌سازی منوی صفحات، اعلان‌ها و جست‌وجوی Explore

## مبنای تغییرات

این نسخه مستقیماً از `P-MZ.zip` تهیه شده است. تغییرات در لایه‌ی مشترک رابط انجام شده‌اند و منطق Engine، الگوریتم‌های بازی، Game Loop، WebSocket و Backend اتاق‌ها تغییر نکرده‌اند.

## ۱. قاب منویی مشترک

کامپوننت `src/components/layout/PageMenuFrame.tsx` و استایل مرکزی `src/components/layout/page-menu-frame.css` مرجع واحد قاب عنوان/توضیح/عملیات صفحات هستند.

این قاب در صفحات Home، Explore، Maze Hub، Profile و نوار Create/Rooms/Live بازی استفاده می‌شود. هر صفحه می‌تواند تعداد و عملکرد متفاوتی از Actionها داشته باشد، اما ساختار قاب و ظاهر پایه‌ی Actionها از یک قرارداد مشترک می‌آید.

در منوی Maze، تب‌های قدیمی قرصی و Glider اختصاصی از ظاهر منو خارج شدند. تب‌ها اکنون از همان ظاهر Actionهای صفحات سایت استفاده می‌کنند؛ منطق انتخاب تب، وضعیت‌ها، شمارنده‌ها و کنترل صفحه‌کلید حفظ شده است.

## ۲. یکپارچه‌سازی Notification

`NotificationCenter` تنها مالک دکمه و پنل اعلان در Dock است. رفتار باز/بسته‌شدن، بستن با کلیک بیرون، Escape و بسته‌شدن هنگام تغییر Route در همین کامپوننت متمرکز است.

در بازبینی بصری بعدی مشخص شد که با وجود یکپارچه‌شدن مالکیت React، پوسته‌ی قدیمی Popover (گوشه‌های گرد، سطح مستقل و نشانگر دایره‌ای) باقی مانده بود. این مورد اصلاح شد: پنل اعلان اکنون از همان هندسه‌ی گوشه‌بریده‌ی `PageMenuFrame`، توکن سطح `--site-navigation-surface`، Border معنایی تم و گوشه‌های مربعی استفاده می‌کند. موقعیت پاپ‌اور متصل به Dock و رفتار تعاملی آن بدون تغییر باقی مانده است.

در سورس این نسخه، سرویس/API یا Store سمت سرور برای داده‌ی Notification وجود ندارد؛ بنابراین این تغییر ظاهر و رفتار یکپارچه‌ی پنل موجود را فراهم می‌کند و ادعای دریافت اعلان زنده یا Push ندارد.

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
- `src/components/notifications/NotificationCenter.tsx`
- `src/components/navigation/SiteNavigation.tsx`
- `src/features/home/use-game-feed-snapshot.ts`
- `src/features/explore/ExplorePage.tsx`
- `src/features/maze/ui/react/MazeMenu.tsx`
- `scripts/check-layout.mjs`
- `scripts/check-svg-theme.mjs`
