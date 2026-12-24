# تغییرات منوی کیف پول — Maze

مبنای تغییر: `online maze cleaned.zip` ارسالی کاربر در 2026-11-18.

## فایل‌های داخل بسته

- `src/platform/wallet/WalletConnectButton.tsx`
- `src/platform/wallet/WalletConnectRuntime.tsx`
- `src/styles/arena.css`

## رفتار جدید

1. گزینه `Disconnect` به منوی Profile / Wallet افزوده شد.
2. عملیات قطع اتصال از hook رسمی `useDisconnect` در Reown AppKit استفاده می‌کند و فقط namespace مربوط به `solana` را قطع می‌کند؛ سایر namespaceهای احتمالی تحت تأثیر قرار نمی‌گیرند.
3. هنگام انجام عملیات، گزینه Disconnect غیرفعال و متن آن `Disconnecting…` می‌شود.
4. در صورت خطا، پیام خطا در همان منو نمایش داده می‌شود و امکان تلاش مجدد وجود دارد.
5. پس از دریافت snapshot قطع اتصال از AppKit، منو بسته و state موقت پاک می‌شود.
6. منوی بیرونی و هر سه گزینه Profile / Wallet / Disconnect با متغیرهای تم فعال، پس‌زمینه، حاشیه و گوشه‌های برش‌خورده شبیه کنترل‌های Theme و Game View طراحی شدند.
7. گروه آیکون و متن هر دکمه به‌صورت افقی در مرکز قرار می‌گیرد.

## موارد حفظ‌شده

- جریان اولیه Connect و بارگذاری تنبل Wallet Runtime.
- باز کردن صفحه Account در Reown با انتخاب Wallet.
- تنظیمات AppKit و فایل `appkit.ts`.
- وضعیت اتصال از `useAppKitAccount`؛ هیچ پاک‌سازی دستی localStorage یا session انجام نمی‌شود.
- سایر بخش‌های Maze، بازی، API، WebSocket و Room Store تغییری نکرده‌اند.

## اعتبارسنجی انجام‌شده

- `npm run check:layout`: موفق.
- `npm run check:css:duplicates`: موفق؛ 18 فایل CSS فعال، بدون تکرارهای گزارش‌شده.
- TypeScript `transpileModule` برای دو فایل TSX تغییر‌یافته: موفق.
- PostCSS parse برای `arena.css`: موفق.
- `npm run typecheck`: در این محیط به علت نصب نبودن تعریف‌های `@types/node` و `vite/client` اجرا نشد.
- Build و آزمون واقعی اتصال/قطع اتصال در مرورگر انجام نشده؛ برای آن به نصب وابستگی‌ها و اتصال یک کیف پول نیاز است.

برای اعمال، محتویات ZIP را در ریشه پروژه استخراج و سه فایل را جایگزین کنید.

## یکسان‌سازی Padding قاب محتوا و حذف فضای خالی Logout (2026-11-28)

مبنای این اصلاح `pro1-maze.zip` بود. علت باقی‌ماندن فاصله این بود که قانون Access پیش از قانون پایه‌ی `.feature-page-shell` و با Specificity برابر تعریف شده بود؛ بنابراین padding سمت راست عمومی که برای ریل Scrollbar رزرو شده بود، در حالت Logout دوباره اعمال می‌شد. با توجه به اینکه Router از قبل `RouteScrollbar` را در Access View Mount نمی‌کرد، علت اصلی فضای خالی همان padding نامتقارن باقی‌مانده بود.

اکنون هر چهار سمت قاب محتوا از `--site-frame-content-padding` واحد استفاده می‌کنند. مقدار این توکن از جمع inset و hit width اسکرول‌بار سفارشی محاسبه می‌شود تا در صفحات عادی هم کنترل Scrollbar به محتوای قابل کلیک/تعامل وارد نشود. قانون Access بعد از قانون پایه و با Specificity بالاتر قرار گرفته و `overflow: hidden` در Logout واقعاً اعمال می‌شود.

اعتبارسنجی معماری، CSS duplicate، SVG/theme و سه تست Identity Bootstrap موفق شدند. Build و Typecheck کامل به‌دلیل موجودنبودن `node_modules` اجرا نشدند؛ تست identity-routes نیز به `better-sqlite3` نیاز دارد که نصب نیست. جزئیات در `CONTENT-SURFACE-PADDING-FIX-FA.md` آمده است.

## بازطراحی کاراکتر بر اساس مرجع Miner و HUD مینیمال (2026-12-24)

مبنای این مرحله `hollld-miner-character-21-blocks.zip` و تصویر `miner.webp` ارسالی کاربر بود.

- شخصیت آبی/فیروزه‌ای قبلی با معدنچی الهام‌گرفته از مرجع جدید جایگزین شد: کلاه ایمنی نارنجی، لباس کار نارنجی، شلوار قهوه‌ای، چکمهٔ تیره، ریش و کلنگ فلزی.
- فایل جدید و نسخه‌دار `public/images/miner/miner-workwear-atlas-v2026.png` شامل ۱۶ فریم ۳۱۲×۳۱۲ در آرایش ۴×۴ و آلفای شفاف واقعی است. فریم‌های حرکت، حفاری عادی، حفاری ارتقایافته و پیروزی به موتور Canvas متصل شدند.
- fallback نقاشی‌شدهٔ کاراکتر قبلی به‌طور کامل حذف شد. حلقهٔ Canvas فقط پس از بارگذاری و Decode کامل Sprite جدید شروع می‌شود؛ نام فایل نسخه‌دار مانع استفاده از نسخهٔ قبلی در کش مرورگر/CDN می‌شود.
- تصویر اصلی همین شخصیت در صفحه Home نیز از فایل `miner-workwear-hero-v2026.png` استفاده می‌کند و آدمک CSS قبلی حذف شد.
- بنر معرفی بازی، عنوان THE DEEP RUN، توضیحات، tagها و کارت PRIMARY SIGNAL به‌طور کامل از صفحه Miner حذف شدند.
- HUD چهار شاخص عمق، ارزش استخراج، اکسیژن و سلامت لباس به نوار کم‌ارتفاع و مینیمال تغییر کرد؛ موبایل چیدمان ۲×۲ دارد.
- شبکهٔ بازی همچنان دقیقاً ۲۱ ستون و ۱۵ ردیف قابل‌مشاهده دارد.

اعتبارسنجی این مرحله: TypeScript `transpileModule` برای دو صفحهٔ تغییر‌یافته، کامپایل مستقل موتور Miner، ۶ assertion شبکه/حرکت، ۷ تست زیرساختی و بررسی آلفای PNG و آرایش Sprite Sheet موفق شدند. Build کامل Vite/Typecheck کل پروژه به دلیل نبود `node_modules` در محیط بسته‌بندی اجرا نشد.
