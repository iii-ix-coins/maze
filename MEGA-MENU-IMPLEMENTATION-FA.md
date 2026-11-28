# گزارش پیاده‌سازی Mega Menu یکپارچه — ۲۸ نوامبر ۲۰۲۶

## مبنای تغییرات

این نسخه بر اساس آرشیو `mega-menu-maze.zip` تهیه شده است. هدف، حذف هدرهای معرفی تکراری صفحات و جایگزینی نوارهای منوی متفاوت با یک Mega Menu واحد، کم‌ارتفاع، چسبان، بدون قاب پیرامونی و با دکمه‌های هم‌عرض است.

## معماری مشترک

- کامپوننت مشترک: `src/components/layout/MegaMenu.tsx`
- استایل مشترک: `src/components/layout/mega-menu.css`
- ارتفاع منو و هر دکمه: ۲۴px، هم‌اندازه‌ی چیپ موجودی Header.
- تعداد ستون‌ها از تعداد آیتم‌ها تعیین می‌شود؛ همه‌ی دکمه‌ها عرض مساوی می‌گیرند و مجموع آن‌ها عرض کامل نوار را پر می‌کند.
- پس‌زمینه و رنگ متن از توکن‌های `--ar-line` و `--tile-bg` گرفته می‌شود تا با چیپ موجودی در تم‌های Light/Dark/Grass هماهنگ باشد.
- منو قاب، Border و پس‌زمینه‌ی جداگانه ندارد؛ چسبان است و Margin آن Padding محتوای Route و فضای افزوده‌ی اسکرول‌بار را جبران می‌کند.
- برای Pointer Hover تغییر رنگ یا Opacity جداگانه تعریف نشده است. حالت فعال و Focus کیبورد همچنان قابل تشخیص‌اند.
- Tooltip پیش‌فرض مرورگر برای همه‌ی آیتم‌ها غیرفعال است؛ فقط در صورت تعیین صریح `title` نمایش داده می‌شود.
- منوی Create/Rooms/Live از همان کامپوننت با `mode="tabs"` استفاده می‌کند تا semantics تب‌ها حفظ شوند؛ شناسه‌های سازگاری قبلی `cgTabs`، `tabCreate`، `tabRooms` و `tabLive` باقی مانده‌اند.

## منوهای هر صفحه

| مسیر/بخش | آیتم‌ها |
|---|---|
| Home | All، For you، Following |
| Explore | Live rooms، Waiting rooms، Ended rooms |
| Maze Hub | Maze Treasury، Maze Coin |
| Create Game | Create، Rooms، Live |
| Notifications | Treasury، Maze |
| Profile | Edit profile، Followings، Flowers، Treasury Deposits، Created Mazes، Joined Mazes |

## حذف ساختارهای قدیمی و عنوان‌های معرفی

- هدرهای معرفی مانند THE MAZE NETWORK، Home، Discover، Explore، PLAY · CREATE · COMPETE و Maze Hub از صفحات اصلی نام‌برده حذف شده‌اند.
- `PageMenuFrame.tsx` و `page-menu-frame.css` از ساختار فعال حذف شده‌اند.
- منوی قدیمی قرصی Create/Rooms/Live، Glider و CSS اختصاصی آن‌ها حذف شده‌اند؛ Wizard، Lobby، شمارنده‌ها، تغییر Tab، داده‌های اتاق و قرارداد DOM موردنیاز Engine حفظ شده‌اند.
- کامپوننت HomeHeroSlider دیگر در Maze Hub استفاده نمی‌شود.
- جست‌وجوی Explore حفظ شده و روی داده‌ی واقعی snapshot موجود `/rooms` و خلاصه‌ی نتایج اخیر فیلتر اعمال می‌کند.

## مرز داده و قابلیت‌های Backend

هیچ API یا داده‌ی ساختگی اضافه نشده است. قابلیت‌های زیر تا زمان اتصال سرویس مربوطه Empty State صادقانه دارند:

- Home: For you و Following، چون سیگنال پیشنهاد و داده‌ی دنبال‌کردن در API فعلی ارائه نشده است.
- Maze Hub: Maze Treasury، چون سرویس خزانه در سورس مبنا متصل نیست؛ Maze Coin از `MarketSummary` موجود استفاده می‌کند.
- Notifications: دسته‌بندی Treasury و Maze در UI وجود دارد، اما Backend/Store رویدادهای Notification در مبنا موجود نیست.
- Profile: Followings، Flowers، Treasury Deposits، Created Mazes و Joined Mazes تا زمان وجود API/Store مربوطه Empty State هستند. Edit profile فعلی حفظ شده است.

## فایل‌های اصلی تغییرکرده

- `src/components/layout/MegaMenu.tsx`
- `src/components/layout/mega-menu.css`
- `src/styles/site.css`
- `src/features/home/HomePage.tsx`
- `src/features/explore/ExplorePage.tsx` و `explore-page.css`
- `src/features/maze/MazeHubPage.tsx`
- `src/features/notifications/NotificationsPage.tsx` و استایل مربوطه
- `src/features/profile/ProfilePage.tsx` و استایل مربوطه
- `src/features/maze/ui/react/MazeMenu.tsx`
- CSSهای Maze در `src/features/maze/styles/`
- `scripts/check-layout.mjs`
- READMEهای معماری و Navigation

## اعتبارسنجی انجام‌شده

- `node scripts/check-layout.mjs` — موفق
- `node scripts/check-css-duplicates.mjs` — موفق؛ ۲۲ فایل CSS فعال بررسی شدند.
- `node scripts/check-svg-theme.mjs` — موفق
- `node --test tests/identity/identity-bootstrap.test.cjs` — سه تست موفق
- جست‌وجوی متن‌های Hero/intro قدیمی در صفحات هدف — موردی پیدا نشد.
- جست‌وجوی ساختار PageMenuFrame و CSS منوی قرصی قدیمی — فقط assertionهای منفی تست معماری باقی مانده‌اند.

## محدودیت اعتبارسنجی محیط

- `npm run typecheck` اجرا شد، اما پیش از بررسی سورس به‌دلیل نصب‌نبودن `@types/node` و `vite/client` متوقف شد.
- `node scripts/check-css-compat.mjs` به‌دلیل نصب‌نبودن `postcss` اجرا نشد.
- Vite/Production Build و تست مرورگر در این محیط انجام نشدند؛ `node_modules` در ZIP موجود نیست.
- پروژه در `.nvmrc` به Node `22.23.4` نیاز دارد؛ محیط فعلی Node `22.16.0` دارد.

بنابراین بررسی‌های معماری/CSS/SVG و تست Identity Bootstrap موفق‌اند، اما Typecheck کامل، Build نهایی و رفتار بصری مرورگر هنوز تأیید نشده‌اند.
