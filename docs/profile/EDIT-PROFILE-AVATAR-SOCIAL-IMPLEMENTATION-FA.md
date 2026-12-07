# گزارش پیاده‌سازی — Edit Profile، آواتار و لینک‌های اجتماعی MAZE

مبنای تغییرات: `bb-maze-default-avatar.zip`

## ۱. تجربه و ظاهر Edit Profile

- تمام ورودی‌های قابل مشاهدهٔ فرم از `clip-path` هندسی MAZE استفاده می‌کنند.
- فونت برچسب‌ها، ورودی‌ها، توضیحات، پیام‌ها و لینک‌های اجتماعی خواناتر شده است.
- ارتفاع Bio ثابت است (`156px`)، تغییر اندازهٔ دستی با `resize: none` حذف شده و محتوای طولانی در خود فیلد قابل پیمایش است؛ ارتفاع فیلد با تایپ کاربر تغییر نمی‌کند.
- فرم در نمایشگر عریض دو ستونه و در نمایشگر باریک تک‌ستونه است؛ اسکرول کلی صفحه همچنان توسط `feature-page-shell` و Scrollbar مشترک سایت مدیریت می‌شود.
- منطق و ظاهر سایر صفحات و حالت Logout تغییر نکرده است.

## ۲. انتخاب، عکاسی و برش آواتار

- دو ورودی مجزا برای انتخاب از Gallery/File Library و گرفتن عکس با دوربین دستگاه اضافه شده‌اند. ورودی دوربین از `capture="user"` استفاده می‌کند و فعال‌بودن آن وابسته به پشتیبانی مرورگر/دستگاه است.
- فرمت‌های ورودی: JPEG/JPG، PNG، WebP، GIF، AVIF و BMP. SVG عمداً پذیرفته نمی‌شود.
- سقف فایل اصلی ۵ MiB است و هم در مرورگر و هم در Route سرور کنترل می‌شود.
- پیش از ذخیره، کاربر تصویر را در قاب مربعی جابه‌جا و با Zoom تنظیم می‌کند.
- خروجی نهایی دقیقاً JPEG با ابعاد `512 × 512` است؛ ابعاد ۵۱۲ برای نمایش با کیفیت در فریم‌های کوچک و بزرگ انتخاب شده است.
- PNG/WebP شفاف هنگام تبدیل به JPEG روی رنگ پس‌زمینهٔ فعال MAZE ترکیب می‌شوند تا بخش شفاف سیاه نشود.
- فایل‌های متحرک مانند GIF به‌صورت تصویر ثابت از فریم اولِ قابل نمایش ذخیره می‌شوند؛ انیمیشن GIF حفظ نمی‌شود.
- Cropper از Canvas داخلی مرورگر استفاده می‌کند و وابستگی NPM جدیدی اضافه نشده است.
- Cropper دارای پشتیبانی Drag با Pointer Events، Zoom، لغو با Escape، قفل اسکرول پس‌زمینه و مدیریت فوکوس/Tab در دیالوگ است.

## ۳. سیاست یک تصویر برای هر حساب

- حساب جدید از `public/css/images/profile/avatar.png` استفاده می‌کند.
- وقتی تصویر سفارشی وجود داشته باشد، انتخاب تصویر جدید ابتدا پنجرهٔ تأیید جایگزینی را نشان می‌دهد.
- پس از تأیید، تصویر وارد Cropper می‌شود؛ تصویر قبلی تا پایان موفق ذخیرهٔ تصویر جدید حفظ می‌شود.
- سرور ابتدا فایل جدید را با نام یکتا در پوشهٔ خصوصی می‌نویسد، سپس `avatar_file_key` حساب را در SQLite به‌روزرسانی می‌کند و پس از موفقیت، فایل قبلی را حذف می‌کند.
- اگر ذخیره یا به‌روزرسانی کلید شکست بخورد، فایل جدید پاک می‌شود و تصویر قبلی باقی می‌ماند.
- گزینهٔ `Use default` نیز تأیید جداگانه دارد؛ پس از موفقیت، کلید تصویر حساب `NULL` می‌شود و فایل قبلی حذف می‌شود.
- هر حساب فقط یک `avatar_file_key` فعال دارد؛ API هیچ URL دلخواه یا تصویر Remote از کاربر نمی‌پذیرد.
- کامپوننت آواتار در صورت در دسترس نبودن فایل سفارشی به PNG پیش‌فرض برمی‌گردد.
- آواتار پروفایل در فریم مربع با `object-fit: cover` نمایش داده می‌شود و قاب دایره‌ای روی فریم اصلی اعمال نمی‌شود.

## ۴. ذخیره‌سازی و امنیت آپلود

فایل‌های آواتار در دیتابیس به‌صورت BLOB ذخیره نمی‌شوند. SQLite فقط کلید فایل را نگه می‌دارد.

- مسیر پیش‌فرض: `shared/data/profile-media`
- متغیر قابل تنظیم: `PROFILE_MEDIA_DIR`
- فایل‌ها با نام تصادفی وابسته به شناسه کاربر، دسترسی فایل محدود و نوشتن موقت/rename اتمیک ذخیره می‌شوند.
- Route آپلود فقط برای Session معتبر و Origin مجاز در دسترس است.
- سرور فقط JPEG خروجی Cropper را قبول می‌کند و Header/ابعاد واقعی JPEG را بررسی می‌کند؛ خروجی باید دقیقاً ۵۱۲×۵۱۲ باشد.
- سقف بدنهٔ Route برابر ۵ MiB است و محدودیت نرخ آپلود نیز اعمال می‌شود.
- Route نمایش تصویر به Session معتبر نیاز دارد، مسیر فایل را از ورودی آزاد نمی‌سازد و کلید درخواست‌شده را با کلید فعال حساب مقایسه می‌کند.
- مسیرهای فایل آپلودی به `.gitignore` اضافه شده‌اند.

### تنظیم الزامی Railway برای ماندگاری تصویر

در سرویس Railway یک Persistent Volume به مسیر `/data` متصل کن و Environment Variable زیر را تنظیم کن:

```env
PROFILE_MEDIA_DIR=/data/profile-media
```

اگر این متغیر به Volume متصل نشود، فایل‌های آپلودی در مسیر محلی Container قرار می‌گیرند و ماندگاری آن‌ها پس از جایگزینی/Deploy مجدد Container تضمین نمی‌شود.

## ۵. لینک‌های اجتماعی

در کنار Website این فیلدها اضافه شده‌اند:

- Telegram
- X
- Instagram
- Discord
- LinkedIn

لینک‌ها در پروفایل عمومی نمایش داده می‌شوند. سرور فقط HTTPS و دامنه‌های متناسب با همان سرویس را می‌پذیرد؛ برای مثال، مقدار Telegram نباید به دامنهٔ نامرتبط اشاره کند. فیلد خالی به `NULL` تبدیل می‌شود.

## ۶. فایل‌های اصلی تغییرکرده

- `src/features/profile/ProfilePage.tsx`
- `src/features/profile/profile-page.css`
- `src/features/profile/AvatarCropper.tsx` (جدید)
- `src/components/account/UserAvatar.tsx`
- `src/styles/style.css`
- `src/platform/identity/identity-types.ts`
- `src/platform/identity/identity-client.ts`
- `src/platform/identity/identity-bootstrap.ts`
- `src/platform/identity/IdentityProvider.tsx`
- `shared/identity/identity-store.js`
- `shared/identity/identity-routes.js`
- `shared/identity/profile-media-store.js` (جدید)
- `shared/api-routes.json`
- `server.js`
- `scripts/check-svg-theme.mjs`
- `tests/identity/profile-media-store.test.cjs` (جدید/گسترش‌یافته)
- `tests/identity/profile-social.test.cjs`
- `tests/identity/identity-bootstrap.test.cjs`
- `src/platform/identity/README.md`
- `.env.example`
- `.gitignore`

## ۷. Routeهای جدید

- `PUT /api/profile-avatar` — آپلود JPEG برش‌خورده، Session و Origin معتبر الزامی.
- `DELETE /api/profile-avatar` — بازگشت به آواتار پیش‌فرض.
- `GET /api/profile-avatar/:userId/:fileKey` — دریافت تصویر با Session معتبر.

## ۸. اعتبارسنجی انجام‌شده

- Layout Check: موفق.
- CSS Duplicate Check: موفق (۲۲ فایل CSS فعال).
- SVG/Theme Contract: موفق.
- Platform Contracts: موفق.
- Platform Tests: ۷ از ۷ موفق.
- Identity Bootstrap tests: ۴ از ۴ موفق.
- Profile media/social tests: ۴ از ۴ موفق؛ برای بارگذاری ماژول Route در محیط بدون وابستگی‌های نصب‌شده، وابستگی‌های خارجی در اجرای محلی تست stub شدند. این اجرا جایگزین تست یکپارچهٔ واقعی با SQLite و Solana SDK نیست.
- Syntax فایل‌های JS تغییرکرده: بررسی شد.
- Syntax فایل‌های TS/TSX تغییرکرده: با TypeScript transpile بررسی شد.
- PostCSS: ۲۲ فایل CSS بدون خطای نحوی Parse شدند.
- ZIP: پس از بسته‌بندی بررسی می‌شود.

## ۹. مواردی که در این محیط تأیید نشده‌اند

- Build کامل Vite و TypeScript typecheck اجرا نشده‌اند؛ `node_modules` در ZIP ورودی نصب نبود.
- تست‌های کامل Identity با `better-sqlite3` و `@solana/web3.js` نصب‌شده اجرا نشده‌اند.
- انتخاب دوربین/گالری، برش واقعی Canvas و نمایش تصویر در مرورگر موبایل/دسکتاپ به‌صورت End-to-End آزمایش نشده‌اند.
- تنظیم Persistent Volume در Railway باید توسط مالک پروژه در Dashboard انجام شود؛ فایل‌های ZIP نمی‌توانند آن Volume را ایجاد یا متصل کنند.

هیچ تغییری در منطق Wallet، SIWS، سیاست تک‌کیف‌پولی، سیاست Profile-only در Logout یا مسیرهای دیگر برنامه اعمال نشده است.
