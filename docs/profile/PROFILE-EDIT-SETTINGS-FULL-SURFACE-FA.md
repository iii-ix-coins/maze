# بازطراحی Edit Profile و Settings به‌صورت صفحهٔ کامل

## مبنای تغییر

`hh-maze-1.2.zip`

## رفتار جدید

در صفحهٔ Profile مالک، با انتخاب Edit Profile یا Settings، محتوای مرکزی به یک صفحهٔ مستقل در همان `feature-page-shell` تبدیل می‌شود.

در حالت Edit Profile و Settings این موارد از DOM خارج می‌شوند:

- هدر پروفایل شامل آواتار، نام و آمار؛
- دکمه‌های Edit Profile و Settings؛
- تب‌های Games و Treasuries؛
- فیلترهای Finished / Waiting / Live و فیلترهای Treasury.

هر دو صفحه یک عنوان و کنترل بازگشت به Profile دارند. با فشردن ×، مالک به نمای اصلی پروفایل برمی‌گردد.

## فایل‌های تغییرکرده

### `src/features/profile/ProfilePage.tsx`

- نمایش دو شاخهٔ مستقل برای `ownerPanel === 'edit'` و `ownerPanel === 'settings'` اضافه شد.
- نمای کامل ابزار فقط وقتی نمایش داده می‌شود که کاربر مالک پروفایل باشد.
- فرم Edit Profile، ذخیرهٔ Bio، Username و Website و پیام‌های موفقیت/خطا حفظ شده‌اند؛ آواتار از فایل پیش‌فرض ثابت استفاده می‌کند و قابل ویرایش نیست.
- گزینه‌های Settings و Copy link حفظ شده‌اند.
- هدر و Games/Treasuries فقط در شاخهٔ نمای اصلی پروفایل رندر می‌شوند.
- وضعیت `data-profile-screen` برای شناسایی صفحهٔ ابزار روی همان route root قرار می‌گیرد.

### `src/features/profile/profile-page.css`

- `.profile-tool-screen` یک سطح تمام‌عرض، شفاف و بدون Border است.
- این سطح Padding یا Scrollbar مستقل ندارد؛ از قاب مشترک سایت و `feature-page-shell` پیروی می‌کند.
- `profile-page[data-profile-screen]` محدودیت عرض ۱۰۸۰ پیکسلی نمای پروفایل را برمی‌دارد تا صفحهٔ ابزار از تمام عرض محتوای مرکزی استفاده کند.
- فرم در نمایشگرهای تا عرض ۶۸۰ پیکسل تک‌ستونه می‌شود.
- جداکنندهٔ بیرونی پنل ابزار حذف شده است؛ جداکننده‌های داخلی ردیف‌های Settings و Border فیلدهای فرم برای خوانایی حفظ شده‌اند.

### `scripts/check-layout.mjs`

آزمون ساختاری اضافه شد تا بررسی کند صفحه‌های ابزار:

- فقط برای مالک باز شوند؛
- مسیر Back to Profile داشته باشند؛
- در شاخهٔ خود هدر پروفایل یا تب‌های Games/Treasuries را رندر نکنند؛
- از قاب مشترک استفاده کنند و Border/Padding مستقل نداشته باشند.

## موارد عمداً تغییرنکرده

- API و ذخیره‌سازی Identity؛
- منطق ویرایش پروفایل و `updateProfile`؛
- Follow/Unfollow و حالت بازدیدکننده؛
- مسیرهای Router و حالت Logout؛
- Scroll owner و Custom Scrollbar؛
- هدر سراسری، Dock و تم‌ها.

## اعتبارسنجی

موفق:

- `node scripts/check-layout.mjs`
- `node scripts/check-css-duplicates.mjs`
- `node scripts/check-svg-theme.mjs`
- `node scripts/check-platform-contracts.mjs`
- تست‌های Platform با Node Test Runner: ۷ از ۷
- بررسی Syntax فایل `ProfilePage.tsx` با TypeScript `transpileModule`
- Parse فایل `profile-page.css` با PostCSS

محدودیت: Typecheck کامل و Build نهایی Vite اجرا نشده‌اند، زیرا `node_modules` در محیط بررسی موجود نبود. تست بصری واقعی مرورگر نیز انجام نشده است.
