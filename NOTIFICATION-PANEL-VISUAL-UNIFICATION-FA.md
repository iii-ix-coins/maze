> **وضعیت: منسوخ شده.** این گزارش مربوط به نسخه‌ی Popover است. در نسخه‌ی فعلی، Notification به Route مستقل `/notifications` تبدیل شده و Popover حذف شده است. گزارش وضعیت فعلی: `NOTIFICATIONS-FIRST-CLASS-ROUTE-FA.md`.

# گزارش اصلاح ظاهری پنل Notification

## مبنای تغییر

این اصلاح روی خروجی قبلی مبتنی بر `P-MZ.zip` انجام شده است. فقط ظاهر پنل Notification در Dock اصلاح شده؛ ساختار React و رفتار تعاملی `NotificationCenter` تغییر نکرده است.

## مشکل

در نسخه‌ی قبلی، مالکیت React و رویدادهای پنل یکپارچه شده بود، اما CSS قدیمی Popover همچنان فعال بود:

- `border-radius: 16px`
- پس‌زمینه‌ی مستقل مبتنی بر `--nav-panel`
- افکت شیشه‌ای و Blur مستقل
- قاب دایره‌ای برای آیکون Empty State

به همین دلیل ظاهر Notification با قاب‌های جدید و گوشه‌بریده‌ی صفحات هماهنگ نشده بود.

## اصلاح انجام‌شده

در `src/styles/site.css`:

- گوشه‌های گرد حذف شدند.
- پوسته‌ی Notification با همان هندسه‌ی Polygon در `PageMenuFrame` ساخته می‌شود: برش بالا-چپ و پایین-راست.
- پس‌زمینه از `--site-navigation-surface` و Border از توکن معنایی `--ar-line` می‌آید؛ بنابراین با Light، Dark و Grass هماهنگ است.
- Blur و سطح Glass مستقل حذف شد.
- آیکون Empty State از قاب دایره‌ای به قاب مربعی تغییر کرد.
- تیتر و متن Empty State با تایپوگرافی سایت هماهنگ شدند.

`src/components/notifications/NotificationCenter.tsx` عمداً تغییر نکرده است؛ موقعیت پنل در Dock، باز/بسته‌شدن، بستن با کلیک بیرون، Escape و بسته‌شدن هنگام تغییر Route حفظ شده‌اند.

## اعتبارسنجی

موفق:

- `node scripts/check-layout.mjs`
- `node scripts/check-css-duplicates.mjs` — ۲۱ فایل CSS فعال
- `node scripts/check-svg-theme.mjs`
- Parse فایل‌های CSS با PostCSS

اجرا نشد:

- Production Build و Typecheck کامل؛ ZIP شامل `node_modules` نیست و نصب وابستگی‌ها در این محیط انجام نشده است.
- تست بصری واقعی مرورگر؛ بنابراین نتیجه‌ی نهایی رندر باید در محیط اجرای پروژه تأیید شود.

## محدودیت عملکردی

در سورس مبنا، API/Store سمت سرور برای اعلان‌ها موجود نیست؛ این اصلاح صرفاً ظاهر Notification موجود را یکپارچه می‌کند و قابلیت اعلان زنده اضافه نمی‌کند.
